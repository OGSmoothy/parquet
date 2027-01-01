# Parquet

L'app du club de basket, pour les parents, les coachs et les admins. PWA mobile, sans étape de build, comme Lectopia et Pokédex.

- **Parents** : prochain match sur l'accueil, réponse présent ou absent, agenda et export calendrier, équipes, coachs, classements, stages et événements avec inscription, bénévoles, covoiturage, discussions, petites annonces.
- **Coachs** : appel, convocations, mot du coach, table de marque, annulation d'une séance avec info aux familles.
- **Admins** : actus, sondages, infos urgentes, matchs, stages, licenciés (import depuis un tableur, dossiers), équipes et horaires, classements, documents, couleurs du club, sauvegarde.

## État : maquette de test pour Celtic La Riche Basket (non officielle)
Joueurs, coachs, matchs, stages et résultats sont fictifs. Logo, adresse du gymnase et créneaux viennent des pages publiques du club et de la ville.

Par défaut, les données restent sur l'appareil. **Espace admin > Partage en ligne** met le club en ligne et donne trois liens : parents, coachs, admins. Le rôle est vérifié côté serveur.

À faire avant d'y mettre de vrais licenciés : projet Supabase au nom du club, comptes personnels, dossiers visibles seulement par la famille et le club, accord du club et information des familles (RGPD). Aujourd'hui, toute personne qui a un lien peut lire tout le contenu.

## Base de données
`supabase.sql` : tables `parquet_espaces` et `parquet_fiches`, accessibles uniquement par quatre fonctions. Pour changer de projet, exécuter ce fichier puis modifier l'adresse et la clé publique en haut de `sync.js`.

## Fichiers
`index.html`, `styles.css`, `data.js` (exemple), `app.js` (parents), `admin.js` (coachs et admins), `sync.js` (partage entre téléphones), `icons.js` (Lucide, licence ISC), polices Sofia Sans (licence OFL), `sw.js` (hors-ligne).

Test local : `python3 -m http.server 8000`.
