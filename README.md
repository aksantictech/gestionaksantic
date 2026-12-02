# Gestion — Aksantic Tech et Imara Invest

Application de gestion d'entreprise : clients, factures, encaissements, dépenses,
contrats, équipe, projets. Vraie base de données PostgreSQL, vraie authentification,
comptes créés par un administrateur avec de vraies adresses email.

**Stack** — Next.js 15 · Supabase (Postgres + Auth) · Tailwind · TypeScript
**Déploiement** — Vercel

---

## Démarrage local

Avec Docker démarré :

```powershell
npm ci
npx supabase start
npx supabase status
npm run dev -- --hostname 127.0.0.1 --port 3312
```

Avant de lancer Next.js, renseigner `.env.development.local` avec les
valeurs de l’instance locale retournées par Supabase : `NEXT_PUBLIC_SUPABASE_URL`
(API URL, port 57321), `NEXT_PUBLIC_SUPABASE_ANON_KEY` (anon ou publishable)
et `SUPABASE_SERVICE_ROLE_KEY` (service_role ou secret). Le schéma et ses
migrations sont chargés par la configuration Supabase au premier démarrage.

Créer et confirmer le compte du propriétaire dans Supabase Auth (Studio local
au port 57323 ou API Admin). Puis, dans l’éditeur SQL, l’activer et lui attribuer
le rôle de super administrateur :

```sql
update public.profiles
set role = 'admin', is_active = true, super_admin = true
where email = 'adresse-du-proprietaire@example.com';
```

Le super administrateur choisit Aksantic Tech ou Imara Invest après connexion.
Dans **Paramètres → Utilisateurs**, les nouveaux comptes rejoignent l’entreprise
affichée. Le super administrateur peut attribuer une entreprise ou les deux à un compte. **Paramètres → Admin** regroupe la fiche société et le taux de change.

## Mise à jour d’une installation existante

Sur une base Supabase existante au niveau de la migration 005, appliquer
`supabase/migration-006.sql` avant de déployer le nouveau code. Cette migration
attribue les données et comptes existants à Aksantic Tech. Promouvoir ensuite
le compte du propriétaire avec la requête ci-dessus. Pour une base neuve,
exécuter `schema.sql` puis les migrations 002 à 010 dans l’ordre.
Sur une installation au niveau 006, appliquer `supabase/migration-007.sql`
et toutes les migrations jusqu’à `supabase/migration-010.sql` dans l’ordre.

Sur l’hébergeur, configurer les trois variables Supabase pour la base cible.
Définir `NEXT_PUBLIC_IMARA_NIF` après vérification du NIF officiel d’Imara.
La clé de service reste côté serveur.

## Facturation et suivi DGI

L’onglet **Factures** conserve la facturation de gestion, le suivi des
encaissements et l’impression de documents identifiés « hors DEF ».
Dans **Suivi DGI**, enregistrer la référence et joindre le PDF émis par le
dispositif fiscal de l’entreprise. La fiscalisation se fait sur e-DEF ou avec
une solution autorisée par la DGI. [Réforme de la facture normalisée](https://dgi.gouv.cd/reforme-de-la-facture-normalisee/).

### Proformas et paiements

**Proformas** permet de créer un document lié à un client, avec ses lignes,
sa devise et sa date de validité. Le téléchargement PDF intègre le logo de
l’entreprise. Dans **Paramètres → Coordonnées bancaires**, l’administrateur
configure les comptes de la société. Le PDF de proforma reprend uniquement
les comptes de la devise du document.

Les factures et proformas utilisent le FC (CDF) par défaut. L’euro et le dollar
sont disponibles en haut de chaque écran et du formulaire **Devise**.
Le choix en haut de l’écran initialise les nouveaux documents. Dans **Paramètres → Admin**,
l’administrateur peut saisir les taux proposés en FC pour un EUR ou un USD.
Le taux enregistré est propre au document ou à l’encaissement.

Dans **Paramètres → Signature et cachet**, le super administrateur dépose,
remplace ou retire les images PNG/JPEG de l’entreprise affichée. Elles sont
ajoutées à l’aperçu imprimable des factures émises et aux PDF de gestion des
factures émises et des proformas. Sur une facture émise, cochez **Inclure le cachet de l’entreprise** dans l’aperçu pour l’ajouter à l’impression et au PDF. Les modèles DEMO et les PDF du DEF gardent
leur contenu d’origine.

### Démonstration locale

```powershell
node --env-file=.env.development.local scripts/charger-demonstration.mjs
```

Cette commande charge cinq clients fictifs et cinq factures en CDF par
entreprise. Les lignes `DEMO/…` proposent le bouton **PDF test**. Chaque
document porte la mention « Démonstration · Hors DEF » et son QR contient les
données d’exemple. La commande cible exclusivement Supabase sur localhost.

## Gestion des comptes

**Paramètres → Mon compte** permet de modifier le nom, l’adresse email, le
poste, le téléphone et le mot de passe. Selon la configuration Supabase Auth,
un changement d’email demande une confirmation.

Dans **Utilisateurs**, les comptes archivés sont accessibles depuis **Archives**
pour restauration ou suppression. Le compte super administrateur est protégé.
L’affectation aux deux entreprises donne le rôle du compte dans chacune et
reste gérée par le super administrateur.

## Rôles

| Rôle | Peut faire |
|---|---|
| Super administrateur | Accès aux deux entreprises et réaffectation des comptes |
| `admin` | Gestion de son entreprise et des comptes qui y sont affectés |
| `finance` | Tout le financier : synthèse, budget, factures, encaissements, dépenses, salaires, taux |
| `membre` | **Activité commerciale seule** : clients, contrats, projets, lettres. Aucun accès au financier, aux salaires, ni aux paramètres. |

Depuis `migration-004`, le cloisonnement du membre est appliqué **dans PostgreSQL** (RLS) et pas seulement dans l'interface : un membre qui interrogerait l'API directement recevrait zéro ligne sur les factures, paiements et dépenses.

## Budget prévisionnel

Le module Budget reprend la logique de votre classeur Excel : des hypothèses (CA de départ, croissance, salaires, charges, taux d'impôt) déroulent une projection sur 12 mois et 3 ans. Rien n'est figé — tout se recalcule depuis les hypothèses.

L'onglet **Prévu vs réel** est le cœur : il place la projection en regard de vos factures et dépenses réelles, mois par mois, avec l'écart en pourcentage. C'est ce qu'aucun tableur ne peut faire, puisque le tableur ne connaît pas vos factures.

> ⚠️ Repris fidèlement du classeur : l'IPR (impôt sur salaires, 15 %) est **désactivé par défaut**, car le fichier d'origine ne l'appliquait pas à la masse salariale. Votre masse réelle sera donc plus lourde que ce prévisionnel. Cochez « Appliquer l'IPR » dans les hypothèses pour un plan plus prudent.

Ces règles vivent dans PostgreSQL (Row Level Security), pas dans l'interface.
Masquer un bouton n'a jamais protégé une donnée : ici, un `membre` qui appellerait
l'API directement se ferait refuser par la base.

---

## Ce qui est dedans

- Connexion par email et mot de passe, session persistante
- Création de comptes par un administrateur, avec mot de passe provisoire généré
- Désactivation d'un compte sans le supprimer (l'historique reste lisible)
- Clients, factures multi-lignes, encaissements partiels, relance visuelle des retards
- Dépenses par catégorie et par compte
- Contrats avec alerte d'échéance à 45 jours
- Équipe et masse salariale
- Projets
- Registre : un fil chronologique unique de tout ce qui bouge
- Synthèse : indicateurs, six derniers mois, principaux clients, postes de dépense, délai moyen d'encaissement
- Lettres transmises et reçues, avec accusé de réception et suivi des relances
- Fichiers (contrats, lettres, accusés) dans un bucket **privé**, accès par lien signé

## Ce qui n'y est pas — assumé

| Manque | Pourquoi | Quand |
|---|---|---|
| TVA, facture normalisée, DEF/e-DEF | Écarté à votre demande | Après clarification du régime avec la DGI |
| Comptabilité SYSCOHADA | Hors périmètre | Grande version |
| Génération PDF des factures | Non tenable dans le délai | **Prochain ajout le plus rentable** |
| Recherche plein texte dans les lettres | — | Grande version |
| Multi-société | Une seule société pour l'instant | Le CDC prévoit `org_id` partout |
| Journal d'audit | — | Grande version |
| Réinitialisation de mot de passe par email | Demande un SMTP configuré | Un admin le change depuis l'onglet Admin |

---

## Le point à ne pas casser

Chaque facture, chaque encaissement et chaque dépense **conserve le taux USD/CDF
de sa propre date**. Modifier le taux dans Paramètres ne réécrit pas le passé.

C'est la seule exigence de la grande version que j'ai refusé de couper. Une base
qui ne stocke qu'un montant sans son taux devient fausse en quelques mois, et la
rattraper coûte une semaine. La garder coûte zéro aujourd'hui.

---

## Sauvegardes

Supabase sauvegarde quotidiennement (plan gratuit : 7 jours de rétention).
Testez une restauration avant d'en avoir besoin — une sauvegarde jamais restaurée
n'est pas une sauvegarde.


---

## En cas de blocage

### Le bouton « Connexion » tourne indéfiniment

Trois causes, par ordre de fréquence :

1. **Variables d'environnement absentes sur Vercel.** `.env.local` est dans
   `.gitignore` : il ne part jamais. Recopiez les trois variables dans
   **Vercel → Settings → Environment Variables**, pour Production **et** Preview,
   puis **redéployez** — un changement de variable ne s'applique pas au
   déploiement en cours.
2. **Cookies perdus à la redirection.** Corrigé dans `middleware.ts` : toute
   redirection recopie les cookies posés par le rafraîchissement de session.
   Si vous aviez une version antérieure, c'était la cause.
3. **Compte désactivé ou profil absent.** Vérifiez :
   ```sql
   select email, role, is_active from profiles;
   ```
   Si la ligne manque, le trigger `handle_new_user` n'a pas tourné : créez-la à
   la main, puis passez le rôle à `admin`.

Ouvrez la console du navigateur (F12) : depuis la correction, toute erreur
s'affiche à l'écran et se journalise. Un écran muet est un écran cassé.

### L'application est lente

- **Région Supabase.** Depuis Kinshasa, un projet hébergé aux États-Unis ajoute
  200 à 400 ms à chaque requête, et le tableau de bord en fait dix. Vérifiez
  dans **Project Settings → General → Region**. Frankfurt ou Londres divisent la
  latence par deux ou trois. La région ne se change pas après coup : il faut un
  nouveau projet et une restauration de sauvegarde. À arbitrer maintenant, tant
  que le volume de données est faible.
- **Le premier chargement charge tout.** Dix tables en parallèle. Acceptable à
  votre volume, à revoir passé quelques milliers de factures.

### « relation "lettres" does not exist »

`supabase/migration-002.sql` n'a pas été exécuté. L'application vous le dit
maintenant explicitement en haut de l'écran.


### Configuration Supabase séparée en production

Pour isoler la production des aperçus Vercel, définir dans le seul
environnement **Production** les trois variables suivantes :

- `NEXT_PUBLIC_GESTION_SUPABASE_URL`
- `NEXT_PUBLIC_GESTION_SUPABASE_ANON_KEY`
- `GESTION_SUPABASE_SERVICE_ROLE_KEY`

Les deux premières sont des valeurs publiques de configuration. La dernière
est une clé secrète côté serveur. Les trois valeurs doivent appartenir au
même projet Supabase. Redéployer pour intégrer les variables publiques au
build Next.js.
