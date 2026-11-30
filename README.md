# Écrans — affichage dynamique

Application de *digital signage* de l'espace de coworking : composition de
contenus (**slides**), regroupement en diaporamas, diffusion en boucle sur les
téléviseurs du lieu (**écrans**).

- **[ECRANS.md](ECRANS.md)** — documentation fonctionnelle (ce que fait l'application).
- **[ECRANS-V2.md](ECRANS-V2.md)** — spécification de la refonte.

> **Branche `vue3`.** Portage de l'interface sur Vue 3 / Vite / Pinia /
> vue-router. La branche `v2` est la production ; celle-ci ne l'est pas encore.

## Démarrer

```bash
npm install
cp .env.modele .env      # puis compléter la clé d'accès aux données
npm run dev              # http://localhost:5174
npm run build            # produit ./dist
npm run preview          # sert ./dist localement
npm test                 # tests de la couche métier
```

| Adresse | Contenu |
|---|---|
| `/` | Administration |
| `/visionner/<slug>` | Lecteur d'un écran (page affichée sur les téléviseurs) |
| `/visionner/slide/<id>` | Un slide isolé, plein écran |

## Pile

| | Version |
|---|---|
| Vue | 3.5 |
| Vite | 8.2 |
| Pinia | 4.0 |
| vue-router | 5.3 |
| Bulma | 0.9 |
| Quill | 1.3 |

Quill est conservé pour une raison précise : les contenus déjà écrits portent
ses classes (`ql-size-large`, `ql-font-serif`, `ql-align-center`…), que la
feuille de rendu sait interpréter. En changer ferait perdre leur mise en forme.

## Organisation

```
index.html              administration
visionner.html          lecteur
vite.config.js
src/
  core/                 métier pur — ne dépend NI de Vue, NI de Pinia, NI du DOM
    config.js           toutes les adresses de services, et nulle part ailleurs
    api.js              accès aux données : opérations métier, jamais de requête brute
    schedule.js         plages horaires (analyse, évaluation, description)
    state.js            état de diffusion d'un slide + explication
    playlist.js         constitution du diaporama d'un écran
    slide-types.js      schéma des types de slides, normalisation
    realtime.js         liaison temps réel avec les lecteurs
    dates.js  media.js  formatage, URLs de médias
  stores/               Pinia : donnees (écrans, slides, liens), medias
  composables/          messages éphémères, liaison temps réel
  components/
    slides/             SlideRender + un composant par type — rendu PARTAGÉ
    etat/               pastille, bandeau, panneau « Pourquoi ? », compteurs
    horaires/           éditeur assisté + mode expert
    medias/             dépôt, liste, sélecteur
    ui/                 navigation, modale, messages
  views/                une vue par écran de l'application
  router/               vue-router, vues chargées à la demande
  admin/  player/       les deux points d'entrée
  styles/
test/                   tests de la couche métier (node:test, sans navigateur)
tools/rapport-horaires.mjs   outil de bascule des plages horaires
public/                 polices, logo, favicons, _redirects, _headers
```

Trois principes structurants :

- **`core/` ne dépend d'aucun framework.** C'est ce qui a permis de passer de
  Vue à du JavaScript nu, puis de revenir à Vue, sans réécrire une seule règle
  de diffusion — et c'est ce qui permet de la tester sans navigateur.
- **`SlideRender` est la seule définition du rendu d'un slide**, utilisée par le
  lecteur comme par l'aperçu de l'administration. Toute divergence entre les
  deux est un défaut.
- **Le lecteur et l'administration sont deux points d'entrée séparés.** Le
  lecteur ne charge ni Bulma, ni Quill, ni le routeur, ni les vues
  d'administration.

## Tests

```bash
npm test              # tout : métier, puis build, puis montage
npm run test:metier   # règles pures, sans navigateur (node:test)
npm run test:montage  # montage des composants et du bundle (vitest + jsdom)
```

Trois niveaux, chacun pour une raison précise :

| Fichiers | Ce qu'ils attrapent |
|---|---|
| `test/schedule.test.mjs`, `test/state.test.mjs` | Les règles de diffusion. `state.test.mjs` vérifie que `computeSlideState` (ce que l'administration affiche) et `eligibleSlides` (ce que le lecteur diffuse) **ne peuvent pas diverger**. |
| `test/montage.test.js` | Les composants s'affichent : fragments, `Teleport`, `Transition` — les mécanismes de Vue qui échouent silencieusement. |
| `test/bundle-*.test.js` | Le **bundle réellement déployé** se monte. |

Le dernier niveau existe parce qu'il a manqué : une panne a atteint la
production alors que le build réussissait et que les sources se montaient. Le
compilateur de templates de Vue n'optimise qu'en production, et le bug ne se
manifestait que là. Les tests de bundle montent donc `dist/`, avec le code
d'accès mémorisé — c'est ce que voit un utilisateur, et c'était précisément la
branche non couverte.

`npm test` reconstruit avant de lancer les tests de montage, pour qu'ils ne
portent jamais sur un `dist/` périmé.

## Build et cache

`npm run build` produit `./dist`, le dossier publié.

Le hash du contenu est dans le **nom** des fichiers (`index-a1b2c3d4.js`). Les
pages HTML ne sont jamais mises en cache ; les assets le sont pour un an, ce qui
est sûr puisqu'une URL ne change jamais de contenu.

Ne pas revenir à des noms stables avec un `?v=` sur la page : il ne s'applique
pas aux imports entre morceaux (`./realtime.js`). Après un déploiement, un
navigateur gardait l'ancien morceau et l'application plantait (ou affichait
`undefined/oauth/authorize` à la connexion) jusqu'à un rechargement forcé.

Poids chargé par le lecteur : environ 50 ko compressés (Vue et le métier),
sans Bulma ni Quill.

## Déploiement

Le projet est hébergé sur **Cloudflare Pages**, relié à ce dépôt GitHub
(`coworking-metz/Ecrans`). La production répond sur `ecrans.pages.dev`.

### Ce qui vit dans le tableau de bord Cloudflare

Pages ne lit aucune configuration versionnée pour ces réglages :

| Réglage | Valeur |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Variables d'environnement | `VITE_APP_SUPABASE_KEY`, et toute variable `VITE_APP_*` |

Vite 8 exige Node `^20.19 || >=22.12`, alors que Cloudflare Pages retombe sur
Node 18 pour les projets anciens. Le fichier `.nvmrc` à la racine impose Node 22
au moment du build ; s'il venait à disparaître, le build échouerait en
production avec une erreur de version.

Vite n'expose au navigateur que les variables préfixées `VITE_`.

### Ce qui vit dans le dépôt

`public/_redirects` et `public/_headers`, copiés tels quels dans `dist/` :

- `/visionner/*` sert la page du lecteur, tout le reste sert l'administration ;
- les pages HTML et le manifeste ne sont jamais mis en cache, les assets le sont
  pour un an.

### Prévisualisation d'une branche

Cloudflare Pages déploie automatiquement les branches non-production sur une URL
de prévisualisation : cette branche est donc consultable sans toucher à la
production.

## Bascule des plages horaires

L'application corrige deux défauts d'évaluation des plages horaires hérités de
la v1 (règles devenues alternatives, numéro de semaine ISO 8601). Avant de
mettre un écran à jour :

```bash
npm run rapport:horaires                       # compare l'ancien et le nouveau
node tools/rapport-horaires.mjs --convertir    # applique les conversions proposées
```

Le détail des cas rencontrés est dans [ECRANS-V2.md, §4.2](ECRANS-V2.md).

## Bibliothèque audio (S3)

Les morceaux des playlists vivent dans le bucket S3 OVH `coworking-metz`, sous `musique/`. Ils se
gèrent depuis l'onglet **Audio** (dossiers, dépôt, suppression) et se choisissent depuis la fiche
d'un écran (« Choisir dans la bibliothèque »). Choisir un dossier **copie** l'URL de ses fichiers
dans le champ `playlist` : un fichier ajouté plus tard au dossier n'est pas repris automatiquement.

Le navigateur ne détient aucune clé S3 : tout passe par la passerelle PHP `passerelle-audio/`
(https://tools.coworking-metz.fr/audio/), qui vérifie le jeton OAuth WordPress (administrateur),
signe les requêtes S3 et renvoie des URLs présignées de 10 minutes pour le dépôt. Les fichiers
déposés reçoivent l'ACL `public-read` : les lecteurs les lisent directement.

Déploiement (serveur `wordpress.coworking-metz.fr`, comme les autres outils) :

```bash
# une fois : configuration HORS du dossier web, avec les clés S3
scp passerelle-audio/audio-config.exemple.php coworking@wordpress.coworking-metz.fr:tools/audio-config.php
ssh coworking@wordpress.coworking-metz.fr 'chmod 600 ~/tools/audio-config.php'   # puis y renseigner access_key / secret_key

# à chaque mise à jour
rsync -a --exclude audio-config.exemple.php passerelle-audio/ coworking@wordpress.coworking-metz.fr:tools/audio/
```

CORS du bucket (une fois, avec l'AWS CLI) — nécessaire pour que le navigateur dépose directement :

```bash
aws s3api put-bucket-cors --endpoint-url https://s3.sbg.io.cloud.ovh.net --bucket coworking-metz \
  --cors-configuration file://passerelle-audio/cors.json
```

`VITE_APP_AUDIO_API` permet de pointer l'administration vers une autre adresse de passerelle.
