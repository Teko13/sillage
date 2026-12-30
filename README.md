# SILLAGE

Site vitrine 3D d'une agence de voyages sur mesure. Une seule page : on est assis au hublot, on le traverse, l'avion se pose sur la page, roule entre les textes, puis repart avec votre projet de voyage.

## Lancer le site

```bash
npm install
npm run dev
```

Le site s'ouvre sur http://localhost:3000. Pour la version de production :

```bash
npm run build
npm start
```

Node 20.9 ou plus récent est nécessaire.

## Variables d'environnement

Copiez `.env.example` vers `.env.local`. Aucune n'est obligatoire pour lancer le site.

| Variable | Rôle |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Adresse publique, sans barre finale. Sert aux liens de partage, au plan du site et aux données structurées. |
| `RESEND_API_KEY` | Clé Resend, pour l'envoi des demandes par e-mail. |
| `TRIP_FROM_EMAIL` | Expéditeur, sur un domaine vérifié chez Resend. |
| `TRIP_TO_EMAIL` | Destinataire des demandes. Plusieurs adresses possibles, séparées par des virgules. |

Tant que les trois dernières ne sont pas toutes remplies, le formulaire reste en **démonstration** : il le dit avant l'envoi, et la confirmation précise que rien n'a été envoyé.

## Ce qu'il faut compléter

- `config/agency.ts` : téléphone, e-mail, adresse, horaires, engagements, puis les informations légales (raison sociale, SIRET, immatriculation au registre des opérateurs de voyages, garant financier, assurance, médiateur, direction de la publication, hébergeur, conditions de vente). Un champ vide ne s'affiche nulle part. En développement, `/informations` liste ce qui manque.
- `config/destinations.ts` : saisons, durées et prix sont des **exemples à valider**. `priceFrom: null` affiche « Sur devis ». `photo` accepte une vraie photo.
- Le texte de confidentialité décrit le fonctionnement réel du site. Faites-le valider et ajoutez la durée de conservation et le responsable du traitement.

## Comment c'est fait

| Dossier | Contenu |
| --- | --- |
| `app/` | Page, page d'informations, route `/api/voyage`, métadonnées |
| `components/` | Interface : hublot, sol, paroi, billet, signature |
| `config/` | Tout ce que l'agence modifie |
| `scene/` | Moteur 3D : avion, cabine, ciel, six paysages, roulage |
| `store/` | États partagés, boucle de rendu unique, défilement |
| `lib/` | Voyage et validation (communs au navigateur et au serveur), tracés |

Trois couches se superposent : le sol en HTML, le canvas transparent qui ne capte aucun clic, puis l'interface en vol. `scene/lib/flight.ts` calcule tout l'état du vol à partir de la seule position de défilement : revenir en arrière ou sauter à une ancre donne donc toujours le même état.

- **Tester sans WebGL** : ajoutez `?webgl=0` à l'adresse.
- **Remplacer l'avion** : indiquez un fichier glTF dans `config/scene.ts` (nez vers +Z, 1 unité = 1 mètre, envergure 30 m). L'avion généré reste si le fichier manque.
- **Limitation d'envoi** : 5 demandes par adresse IP toutes les 10 minutes, comptées en mémoire. Avec plusieurs instances, branchez un stockage partagé.
