# Famille Amrani — arbre généalogique

Site familial privé : un arbre visuel, pensé d'abord pour le téléphone, et une fiche par personne.
Chaque portrait est cadré dans une **arche** (la niche d'une porte ou d'une fenêtre de médina) : c'est le motif du site.

Stack : Next.js 16 (App Router) · Payload CMS 3 · PostgreSQL (Neon) · Vercel (+ Vercel Blob pour les photos) · Tailwind CSS 4 · TypeScript.

## Démarrer en local

```bash
npm install
cp .env.example .env      # puis renseigner DATABASE_URL (Postgres local ou Neon) et PAYLOAD_SECRET
npm run dev               # http://localhost:3000
npm run seed              # facultatif : famille FICTIVE de 20 personnes + 2 comptes de test
```

En développement, Payload crée les tables tout seul. Sans `BLOB_READ_WRITE_TOKEN`, les photos vont dans `./.media`.

Le seed crée `admin@amrani.test` et `famille@amrani.test` (mot de passe affiché dans la console). Il refuse de tourner en production.

Autres commandes : `npm run typecheck` · `npm run check:layout` (vérifie la mise en page de l'arbre, y compris toutes les branches repliées et les données incohérentes).

## Utilisation

| Qui | Peut |
|---|---|
| **Administrateur** | tout : ajouter/modifier/supprimer des membres, gérer les comptes, régler le site (`/admin`) |
| **Membre de la famille** | consulter l'arbre, ajouter ou remplacer une photo. Rien d'autre (verrouillé champ par champ) |
| **Visiteur** | rien, sauf si « Arbre public » est coché ; jamais de modification ni d'envoi de photo |

- **Premier compte** : ouvrir `/admin` et le créer. Le tout premier compte devient administrateur.
- **Comptes de la famille** : Administration → Utilisateurs → Créer, rôle « Membre de la famille ».
- **Public ou privé** : Administration → Réglages du site → « Arbre public » (décoché par défaut). Les images sont servies par Payload avec le même contrôle d'accès.
- **Ajouter quelqu'un** : Contenu → Membres → Créer. Il suffit de renseigner les **parents** : les frères et sœurs sont déduits, et deux parents d'un même enfant sont affichés comme un couple. Les conjoints sans enfants se saisissent dans « Partenaires » (d'un seul côté).
- **Dates** : si seule l'année est connue, saisir le 1er janvier et cocher « N'afficher que les années ».

## Architecture

```
src/
  payload.config.ts        Payload : collections, Postgres (Neon), Vercel Blob, interface en français
  collections/
    People.ts              membres (champs structurés, relations, droits par champ)
    Media.ts               photos (WebP, 3 tailles : thumb 240, card 480, portrait 960×1200)
    Users.ts               comptes (admin / famille), 1er compte = admin
  globals/Settings.ts      titre, sous-titre, arbre public ou privé
  lib/
    access.ts              toutes les règles d'accès au même endroit
    auth.ts, people.ts     utilisateur courant, garde de page, chargement des membres (1 requête, en cache)
    tree/                  moteur de l'arbre : pur TypeScript, sans DOM ni React
      relations.ts           parents, partenaires, enfants, fratries
      layout.ts              positions des cartes, liens, couples, branches
  components/
    tree/TreeViewer.tsx    arbre interactif (glisser, pincer, replier, branches)
    tree/PersonCard.tsx    carte d'un membre
    PortraitEditor.tsx     photo : aperçu, réduction, envoi, remplacement
  app/(frontend)/          site : accueil, /membres/[id], /connexion
  app/(payload)/           admin Payload (/admin) et API (/api)
  migrations/              migrations SQL (appliquées au build sur Vercel)
scripts/                   seed, démo, vérification de la mise en page
```

### Le rendu de l'arbre

**Choix : cartes en HTML + un seul SVG pour les traits**, positionnés par un calcul maison (`layout.ts`), sans bibliothèque de graphes.

- Le texte reste net à tous les zooms, les cartes sont de vrais liens (clavier, lecteurs d'écran), et la page individuelle s'ouvre d'un toucher.
- Dépendances ajoutées : aucune (pas de d3, React Flow ni autre). Le calcul tient en un fichier testable.
- La mise en page s'exécute dans le navigateur : replier une branche est instantané, sans aller-retour serveur.
- Les gestes agissent sur une seule transformation CSS, hors de React : pas de re-rendu pendant un glissement ou un pincement, donc fluide sur téléphone.

**Règles de mise en page**

- Un bloc = une personne et son ou ses conjoints côte à côte (un trait safran + un nœud les relie). Les remariages sont gérés : *Hind – Youssef – Khadija*, chacune avec ses enfants.
- Chaque personne est dessinée une seule fois, sous ses parents. Quand deux cousins se marient (fréquent), chacun reste dans sa branche et l'un apparaît aussi à côté de son conjoint sous forme de carte estompée qui renvoie vers sa fiche.
- Largeur d'un sous-arbre = max(largeur du couple, somme des enfants) ; le couple est centré au-dessus.
- Données incohérentes (cycle, parent inconnu, auto-référence) : tout le monde apparaît quand même.

**Sur téléphone** (priorité du projet)

- À l'ouverture : cartes de 108 px, centrées sur l'ancêtre. On ne réduit jamais l'arbre pour tout faire tenir.
- Un doigt : glisser (avec inertie). Deux doigts : pincer. Boutons + / − / vue d'ensemble pour ceux qui préfèrent.
- Une rangée de **raccourcis par branche** en bas de l'écran (un prénom = un saut animé vers sa branche).
- Bouton ⊖ / ⊕ sous chaque couple pour replier une branche ; le bouton touché reste sous le doigt.
- Zones tactiles ≥ 44 px, champs en 16 px (pas de zoom automatique sur iOS).
- Depuis une fiche, « L'arbre » ramène sur la personne (entourée de safran), pas au début.

Pour des centaines de personnes, ce rendu reste fluide ; au-delà de quelques centaines, il faudrait ne dessiner que ce qui est à l'écran.

## Modèle de données

**People** — tous les champs sont facultatifs sauf le prénom.

- Identité : `firstName`, `lastName`, `gender` (libellés seulement), `birthDate`, `deathDate`, `datesYearOnly`, `photo` → Media
- Trois lieux **distincts**, jamais supposés identiques : `birth`, `origin` (famille / branche), `residence`.
  Chacun : `place` (ville ou village), `province` (province / préfecture), `region`, `country`, `latitude`, `longitude` (facultatifs)
- Activité : `occupation`, `workplace`, `activityDescription`
- Famille : `parents` (2 max), `partners`, `order`. Les **frères et sœurs et les enfants sont calculés**, jamais stockés.
- `fullName` : calculé automatiquement.

**Media** — photos converties en WebP, original plafonné à 2000 px, trois tailles pour l'arbre, les listes et la fiche.

**Users** — `role` : `admin` ou `family`.  **Settings** — `siteTitle`, `tagline`, `publicTree`.

### Ce qu'affiche la fiche

Portrait, nom, dates, lien de parenté, famille, puis le **parcours géographique** (origine de la famille → naissance → résidence) et l'activité. Un champ vide n'est jamais affiché ; une section sans contenu disparaît.

## Photos

Les photos de téléphone font 5 à 12 Mo et les fonctions Vercel refusent plus de 4,5 Mo. Le navigateur réduit donc l'image (2000 px max, orientation respectée) avant l'envoi, ce qui donne de 300 Ko à 1 Mo. Payload génère ensuite les tailles WebP. Remplacer une photo supprime l'ancienne.

## Déployer (Vercel + Neon)

1. **Neon** : créer un projet, copier la chaîne de connexion avec « Connection pooling » cochée.
2. **GitHub** : pousser le code, puis l'importer dans Vercel.
3. **Vercel Blob** : Storage → Create → Blob → *Connect to project* (ajoute `BLOB_READ_WRITE_TOKEN`).
4. **Variables d'environnement** du projet Vercel :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | chaîne Neon |
   | `PAYLOAD_SECRET` | longue chaîne aléatoire (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
   | `NEXT_PUBLIC_SERVER_URL` | l'adresse finale du site, sans `/` final (indispensable pour la connexion sur un domaine personnalisé) |
   | `BLOB_READ_WRITE_TOKEN` | ajoutée par l'étape 3 |

5. `vercel.json` demande déjà `npm run build:vercel` : il applique les migrations puis construit le site.
6. Ouvrir `/admin`, créer le premier compte (administrateur), puis les comptes de la famille.

**Quand le modèle de données change** (nouveau champ…) : `npm run payload migrate:create nom_du_changement`, relire et commiter le fichier généré dans `src/migrations/`. Il sera appliqué au prochain déploiement.

À savoir : si la migration échoue avec l'adresse « pooler » de Neon, utiliser l'adresse directe (sans `-pooler`) pour le build.

## Évolution : carte géographique

Déjà prêt : trois lieux distincts et structurés, avec province/préfecture, région, pays et coordonnées GPS facultatives. Pour ajouter la carte : lire `getPeople()` (`lib/people.ts`), regrouper par `origin` / `birth` / `residence`, ajouter une page `/carte`. Aucun changement du modèle n'est nécessaire. Garder le même libellé de pays partout (« Maroc », « France »…) pour pouvoir filtrer.

## Hors périmètre de cette version

Recherche avancée, messagerie, commentaires, biographies détaillées, statistiques, généalogie complexe (adoptions, unions successives datées…).

`AGENTS.md` est généré automatiquement par `next dev` ; il est ignoré par git.
