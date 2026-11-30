<?php
/**
 * Passerelle vers le bucket S3 de la bibliothèque audio.
 *
 * Déployée sur https://tools.coworking-metz.fr/audio/. Les clés S3 vivent dans
 * ../audio-data/config.php (dossier non lisible du web, ACL pour PHP) et ne quittent jamais le serveur : le
 * navigateur reçoit des URLs présignées de 10 minutes pour envoyer un fichier.
 *
 * Accès réservé aux administrateurs WordPress : le jeton OAuth de l'admin est
 * transmis dans `X-WP-Token` et vérifié auprès de WP à chaque appel.
 *
 * Actions (POST JSON `{ action, … }`) :
 *   list    { prefix }           → { prefixe, dossiers, fichiers }
 *   upload  { cle, type }        → { url }   (PUT présigné)
 *   mkdir   { prefixe }          → { ok }
 *   delete  { cles, prefixes }   → { supprimes }
 *   expand  { cles, prefixes }   → { urls }  (dossiers déroulés récursivement)
 */

declare(strict_types=1);

$cfg = require dirname(__DIR__) . '/audio-data/config.php';

const UA = 'coworking-audio-gateway/1.0'; // Cloudflare refuse les User-Agent par défaut.
const EXT_AUDIO = '/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i';

class Refus extends Exception
{
    public function __construct(string $m, public int $status = 400)
    {
        parent::__construct($m);
    }
}

function repondre($corps, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($corps, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/* ---- CORS ----------------------------------------------------------------- */

$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origine && in_array($origine, $cfg['origines'], true)) {
    header("Access-Control-Allow-Origin: $origine");
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: content-type, x-wp-token');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Max-Age: 600');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

/* ---- Accès ---------------------------------------------------------------- */

function http(string $methode, string $url, array $entetes = [], ?string $corps = null): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => $methode,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 30,
        CURLOPT_USERAGENT      => UA,
        CURLOPT_HTTPHEADER     => $entetes,
    ]);
    if ($corps !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $corps);
    }
    $texte = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return [$status, (string) $texte];
}

function verifierAdmin(array $cfg, string $jeton): void
{
    if ($jeton === '') {
        throw new Refus('Connexion requise.', 401);
    }
    [$status, $texte] = http('GET', rtrim($cfg['wp_url'], '/') . '/oauth/me/', ["Authorization: Bearer $jeton"]);
    if ($status !== 200) {
        throw new Refus('Session expirée.', 401);
    }
    $me = json_decode($texte, true) ?: [];
    $admin = in_array('administrator', $me['user_roles'] ?? [], true) || !empty($me['capabilities']['manage_options']);
    if (!$admin) {
        throw new Refus('Accès réservé aux administrateurs.', 403);
    }
}

/* ---- S3 (signature V4 en paramètres de requête) --------------------------- */

function encoderCle(string $cle): string
{
    return implode('/', array_map('rawurlencode', explode('/', $cle)));
}

/** URL présignée (chemin « path-style » : endpoint/bucket/clé). */
function presigner(array $cfg, string $methode, string $cle = '', array $query = [], int $expire = 600, array $entetes = []): string
{
    $hote = parse_url($cfg['endpoint'], PHP_URL_HOST);
    $date = gmdate('Ymd\THis\Z');
    $jour = substr($date, 0, 8);
    $portee = "$jour/{$cfg['region']}/s3/aws4_request";

    $query += [
        'X-Amz-Algorithm'     => 'AWS4-HMAC-SHA256',
        'X-Amz-Credential'    => "{$cfg['access_key']}/$portee",
        'X-Amz-Date'          => $date,
        'X-Amz-Expires'       => (string) $expire,
        'X-Amz-SignedHeaders' => implode(';', array_merge(['host'], array_keys($entetes))),
    ];
    ksort($query);
    $chaine = implode('&', array_map(
        fn($k, $v) => rawurlencode((string) $k) . '=' . rawurlencode((string) $v),
        array_keys($query),
        $query
    ));

    $uri = '/' . $cfg['bucket'] . ($cle !== '' ? '/' . encoderCle($cle) : '');
    // En-têtes signés (minuscules, triés) : le client devra les envoyer à l'identique.
    ksort($entetes);
    $bloc = "host:$hote\n";
    foreach ($entetes as $nom => $valeur) {
        $bloc .= "$nom:$valeur\n";
    }
    $signes = implode(';', array_merge(['host'], array_keys($entetes)));
    $canonique = "$methode\n$uri\n$chaine\n$bloc\n$signes\nUNSIGNED-PAYLOAD";
    $aSigner = "AWS4-HMAC-SHA256\n$date\n$portee\n" . hash('sha256', $canonique);

    $k = hash_hmac('sha256', 'aws4_request',
        hash_hmac('sha256', 's3',
            hash_hmac('sha256', $cfg['region'],
                hash_hmac('sha256', $jour, 'AWS4' . $cfg['secret_key'], true), true), true), true);
    $signature = hash_hmac('sha256', $aSigner, $k);

    return rtrim($cfg['endpoint'], '/') . $uri . '?' . $chaine . '&X-Amz-Signature=' . $signature;
}

function urlPublique(array $cfg, string $cle): string
{
    return rtrim($cfg['public_base'], '/') . '/' . encoderCle($cle);
}

/** Liste un préfixe ; hors récursif, ne descend pas dans les sous-dossiers. */
function lister(array $cfg, string $prefixe, bool $recursif = false): array
{
    $dossiers = [];
    $fichiers = [];
    $suite = '';
    do {
        $q = ['list-type' => '2', 'prefix' => $prefixe];
        if (!$recursif) {
            $q['delimiter'] = '/';
        }
        if ($suite !== '') {
            $q['continuation-token'] = $suite;
        }
        [$status, $xml] = http('GET', presigner($cfg, 'GET', '', $q));
        if ($status !== 200) {
            throw new Exception("Liste S3 impossible ($status).");
        }
        $doc = simplexml_load_string(preg_replace('/\sxmlns="[^"]+"/', '', $xml));
        foreach ($doc->Contents ?? [] as $c) {
            $cle = (string) $c->Key;
            if (str_ends_with($cle, '/')) {
                continue; // marqueur de dossier
            }
            $fichiers[] = [
                'cle'       => $cle,
                'taille'    => (int) $c->Size,
                'modifieLe' => (string) $c->LastModified,
            ];
        }
        foreach ($doc->CommonPrefixes ?? [] as $p) {
            $dossiers[] = (string) $p->Prefix;
        }
        $suite = ((string) $doc->IsTruncated === 'true') ? (string) $doc->NextContinuationToken : '';
    } while ($suite !== '');

    return [$dossiers, $fichiers];
}

/* ---- Chemins -------------------------------------------------------------- */

/**
 * Chemin relatif à la bibliothèque (celui que voit l'admin) → clé S3 complète.
 * Refuse tout ce qui sortirait de la bibliothèque.
 */
function chemin(array $cfg, $valeur, bool $dossier = false): string
{
    $s = ltrim((string) ($valeur ?? ''), '/');
    if (preg_grep('/^\.\.$/', explode('/', $s)) || str_contains($s, '\\') || preg_match('/[\x00-\x1f]/', $s)) {
        throw new Refus('Chemin invalide.');
    }
    $cle = $cfg['prefix'] . $s;
    return ($dossier && $cle !== '' && !str_ends_with($cle, '/')) ? "$cle/" : $cle;
}

/** Toutes les clés visées : fichiers choisis + contenu récursif des dossiers. */
function resoudre(array $cfg, $cles, $prefixes): array
{
    $out = [];
    foreach (is_array($cles) ? $cles : [] as $c) {
        $cle = chemin($cfg, $c);
        if ($cle !== '' && !str_ends_with($cle, '/')) {
            $out[$cle] = true;
        }
    }
    foreach (is_array($prefixes) ? $prefixes : [] as $p) {
        [, $fichiers] = lister($cfg, chemin($cfg, $p, true), true);
        foreach ($fichiers as $f) {
            $out[$f['cle']] = true;
        }
    }
    $liste = array_keys($out);
    natcasesort($liste);
    return array_values($liste);
}

/* ---- Actions -------------------------------------------------------------- */

function actionList(array $cfg, array $c): array
{
    $base = chemin($cfg, $c['prefix'] ?? '', true);
    $n = strlen($cfg['prefix']);
    [$dossiers, $fichiers] = lister($cfg, $base);
    return [
        'prefixe'  => substr($base, $n),
        'dossiers' => array_map(fn($p) => [
            'prefixe' => substr($p, $n),
            'nom'     => rtrim(substr($p, strlen($base)), '/'),
        ], $dossiers),
        'fichiers' => array_map(fn($f) => [
            'cle'       => substr($f['cle'], $n),
            'nom'       => substr($f['cle'], strlen($base)),
            'taille'    => $f['taille'],
            'modifieLe' => $f['modifieLe'],
            'url'       => urlPublique($cfg, $f['cle']),
            'audio'     => (bool) preg_match(EXT_AUDIO, $f['cle']),
        ], $fichiers),
    ];
}

function actionUpload(array $cfg, array $c): array
{
    $k = chemin($cfg, $c['cle'] ?? '');
    if ($k === '' || str_ends_with($k, '/')) {
        throw new Refus('Nom de fichier invalide.');
    }
    if (!preg_match(EXT_AUDIO, $k)) {
        throw new Refus('Seuls les fichiers audio sont acceptés.');
    }
    // ACL signée en en-tête : le fichier est lisible publiquement par les lecteurs.
    $entetes = ['x-amz-acl' => 'public-read'];
    return ['url' => presigner($cfg, 'PUT', $k, [], 600, $entetes), 'entetes' => $entetes, 'url_publique' => urlPublique($cfg, $k)];
}

function actionMkdir(array $cfg, array $c): array
{
    $p = chemin($cfg, $c['prefixe'] ?? '', true);
    if ($p === '' || $p === $cfg['prefix']) {
        throw new Refus('Nom de dossier invalide.');
    }
    [$status] = http('PUT', presigner($cfg, 'PUT', $p), ['Content-Length: 0'], '');
    if ($status >= 300) {
        throw new Exception("Création du dossier impossible ($status).");
    }
    return ['ok' => true];
}

function actionDelete(array $cfg, array $c): array
{
    $prefixes = is_array($c['prefixes'] ?? null) ? $c['prefixes'] : [];
    foreach ($prefixes as $p) {
        if (chemin($cfg, $p, true) === $cfg['prefix']) {
            throw new Refus('Suppression de la racine refusée.');
        }
    }
    $toutes = resoudre($cfg, $c['cles'] ?? [], $prefixes);
    // Les marqueurs de dossier ne sont pas listés : on les retire explicitement.
    $marqueurs = array_map(fn($p) => chemin($cfg, $p, true), $prefixes);
    foreach (array_merge($toutes, $marqueurs) as $k) {
        [$status] = http('DELETE', presigner($cfg, 'DELETE', $k));
        if ($status >= 300 && $status !== 404) {
            throw new Exception("Suppression impossible ($status).");
        }
    }
    return ['supprimes' => count($toutes)];
}

function actionExpand(array $cfg, array $c): array
{
    $cles = resoudre($cfg, $c['cles'] ?? [], $c['prefixes'] ?? []);
    $audio = array_values(array_filter($cles, fn($k) => preg_match(EXT_AUDIO, $k)));
    return ['urls' => array_map(fn($k) => urlPublique($cfg, $k), $audio)];
}

/* ---- Entrée --------------------------------------------------------------- */

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        throw new Refus('Méthode non autorisée.', 405);
    }
    $cfg['prefix'] = ltrim(rtrim($cfg['prefix'] ?? '', '/') . '/', '/');
    if ($cfg['prefix'] === '/') {
        $cfg['prefix'] = '';
    }
    verifierAdmin($cfg, $_SERVER['HTTP_X_WP_TOKEN'] ?? '');

    $corps = json_decode((string) file_get_contents('php://input'), true) ?: [];
    $action = match ($corps['action'] ?? '') {
        'list'   => 'actionList',
        'upload' => 'actionUpload',
        'mkdir'  => 'actionMkdir',
        'delete' => 'actionDelete',
        'expand' => 'actionExpand',
        default  => throw new Refus('Action inconnue.'),
    };
    repondre($action($cfg, $corps));
} catch (Refus $e) {
    repondre(['message' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('[audio] ' . $e->getMessage());
    repondre(['message' => $e->getMessage() ?: 'Erreur.'], 500);
}
