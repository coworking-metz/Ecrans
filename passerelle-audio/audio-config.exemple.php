<?php
// À copier en ~/tools/audio-data/config.php (dossier fermé au web, voir README), puis à compléter.
return [
    'wp_url'     => 'https://www.coworking-metz.fr',
    'bucket'     => 'coworking-metz',
    'region'     => 'sbg',
    'endpoint'   => 'https://s3.sbg.io.cloud.ovh.net',
    'public_base' => 'https://coworking-metz.s3.sbg.io.cloud.ovh.net',
    'prefix'     => 'musique/',
    'access_key' => '',
    'secret_key' => '',
    // Adresses de l'administration autorisées à appeler la passerelle.
    'origines'   => ['https://ecrans.coworking-metz.fr', 'http://localhost:5174'],
];
