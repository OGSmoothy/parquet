# Parquet

L'app du club de basket, pour les parents, les coachs et les admins. PWA mobile, sans étape de build, comme Lectopia et Pokédex.

- **Parents et licenciés** : reconnus par le nom et la date de naissance du licencié. Prochain match, réponse présent ou absent, agenda, équipes, classements, stages.
- **Coachs** (mot de passe) : actus, matchs, stages, documents, appel, scores en direct.
- **Admins** (mot de passe) : tout ce que font les coachs, plus sondages, actus, sondages, infos urgentes, matchs, stages, licenciés (import depuis un tableur, dossiers), équipes et horaires, classements, documents, couleurs du club, sauvegarde.

## État : maquette de test pour Celtic La Riche Basket (non officielle)
Joueurs, coachs, matchs, stages et résultats sont fictifs. Logo, adresse du gymnase et créneaux viennent des pages publiques du club et de la ville.

## Sécurité
- Le code publié ne contient aucune donnée du club. Rien ne s'affiche avant de s'identifier.
- Le serveur vérifie chaque lecture et chaque écriture. Une famille ne reçoit que l'effectif de ses équipes (prénom et initiale), des présences anonymes, et jamais de date de naissance.
- Mots de passe hachés (bcrypt), jetons stockés sous forme d'empreinte, essais limités par connexion et par licencié.
- Les admins voient qui est connecté, retirent un accès et changent les mots de passe.
- Pas de messagerie : les échanges libres entre adultes et mineurs demandent une modération que le club n'a pas.

Avant d'y mettre de vrais licenciés : projet Supabase au nom du club, accord du bureau, information des familles (RGPD), un compte nominatif par coach.

## Base de données
`supabase/1-acces.sql` puis `supabase/2-notifications.sql` : quatre tables `parquet_*`, accessibles uniquement par des fonctions. Pour changer de projet, exécuter ces deux fichiers, déployer la fonction `supabase/parquet-push.ts` (sans vérification JWT, elle contrôle son propre secret), adapter `push_url`, puis modifier l'adresse et la clé publique en haut de `sync.js`.

## Fichiers
`index.html`, `styles.css`, `data.js` (exemple), `app.js` (parents), `admin.js` (coachs et admins), `push.js` (notifications), `publier.js` (modèles et suggestions d'actus), `sync.js` (accès et synchronisation), `splash.js` (animation de démarrage), `icons.js` (Lucide, licence ISC), polices Sofia Sans (licence OFL), `sw.js` (hors-ligne).

Test local : `python3 -m http.server 8000`.

## Publier une mise à jour
Augmenter `VERSION` dans `sw.js`, puis pousser sur `main`. Les appareils ouverts proposent « Actualiser ».
