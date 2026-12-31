# My House — Technical Specification MVP

> **Version :** 1.11
> **Statut :** En validation
> **Prérequis :** [`ARCHITECTURE.md`](./ARCHITECTURE.md) v1.11 — en validation
> **Scope :** Spécifications d'implémentation complètes pour le périmètre MVP

---

## Table des Matières

1. [Structure du Projet](#1-structure-du-projet)
2. [Modèle de Données](#2-modèle-de-données)
3. [Abstraction Storage](#3-abstraction-storage)
4. [Stack de Notification](#3bis-stack-de-notification)
5. [Contrat API](#4-contrat-api)
6. [Génération des Types TypeScript](#5-génération-des-types-typescript)
7. [Stratégie de Tests](#6-stratégie-de-tests)
8. [Infrastructure Docker](#7-infrastructure-docker)
9. [Variables d&#39;Environnement](#8-variables-denvironnement)
10. [Exclusions MVP](#9-exclusions-mvp)

---

## 1. Structure du Projet

### 1.1 Backend

```
backend/
├── Cargo.toml
├── Dockerfile
├── compose-backend.yml
├── askama.toml                        # Répertoire des templates email (modules/notifications/templates)
├── .env.example
├── migrations/                        # sqlx migrate — fichiers horodatés .sql, forward-only
│   ├── 20260709000000_baseline.sql
│   ├── 20260729041038_baseline_schema.sql
│   ├── 20260729044830_triggers_functions.sql
│   ├── 20260830120000_users_profile_completeness.sql
│   ├── 20260912081021_owner_requests_secondary_phone.sql
│   ├── 20260927094513_listings_published_at.sql
│   ├── 20261024053122_search_vector_english_type_labels.sql
│   ├── 20261115090000_admin_password_login.sql
│   ├── 20261115114340_users_email_canonical.sql
│   ├── 20261115130252_refresh_tokens_retention.sql
│   ├── 20261220180000_listing_features.sql
│   ├── 20261227120000_drop_admin_login_lock_columns.sql
│   └── 20261231120000_listing_media_card_version.sql  # card_storage_key, card_url
├── seed/
│   └── seed_listings.sql
└── src/
    ├── main.rs                        # Composition root : config, pool, cache, storage, bootstrap admin
    ├── lib.rs
    ├── app_server.rs                  # Bind, serve, graceful shutdown (SIGINT / SIGTERM)
    ├── app_state.rs                   # AppState injecté via State<AppState>
    ├── route.rs                       # Routers des modules sous /api/v1, /health, Swagger UI en development seulement
    ├── api_doc.rs                     # Métadonnées OpenAPI (utoipa)
    ├── bin/
    │   └── gen_openapi.rs             # Écrit frontend/docs-frontend/openapi.json sans DB ni serveur
    │
    ├── config/
    │   └── mod.rs                     # AppConfig — chargement et validation des env vars
    │
    ├── middleware/
    │   ├── mod.rs
    │   ├── cors.rs                    # CorsLayer (tower-http), origines lues dans ALLOWED_ORIGINS
    │   ├── logging.rs                 # tracing + request_id
    │   ├── metrics.rs                 # Compteur et durée des requêtes HTTP, couche la plus externe
    │   ├── rate_limit.rs              # Limite générique par IP, IPv6 comptée par /64 (complète le rate-limit OTP)
    │   └── timeout.rs                 # Durée maximale d'une requête (408) et inactivité du corps
    │
    ├── infra/
    │   ├── mod.rs
    │   ├── db.rs                      # Pool sqlx::PgPool
    │   ├── health.rs                  # GET /health (PostgreSQL)
    │   ├── mailer.rs                  # Client SMTP (lettre), compteur des envois par template et résultat
    │   ├── metrics.rs                 # Recorder Prometheus, écoute /metrics sur METRICS_ADDR, échantillonnage du pool
    │   ├── cache/
    │   │   ├── mod.rs
    │   │   ├── provider.rs            # trait AppCacheProvider
    │   │   └── moka.rs                # impl moka — OTP et tickets d'inscription, is_active, rejeu refresh, rate-limits
    │   └── storage/
    │       ├── mod.rs                 # Factory : STORAGE_PROVIDER=local, seule valeur acceptée au MVP
    │       ├── provider.rs            # trait StorageProvider (incl. presigned_url, non utilisé au MVP)
    │       ├── local_fs.rs            # impl LocalFsStorage (MVP) — AwsS3Storage ajouté en V2
    │       ├── cleanup.rs             # Suppression best-effort d'une liste de clés
    │       └── test_support.rs        # Storage factice pour les tests unitaires
    │
    ├── modules/                       # Tests unitaires dans un bloc #[cfg(test)] de chaque fichier
    │   ├── auth/
    │   │   ├── mod.rs
    │   │   ├── router.rs
    │   │   ├── handler.rs
    │   │   ├── service.rs
    │   │   ├── repository.rs          # refresh_tokens CRUD
    │   │   ├── model.rs
    │   │   └── dto.rs                 # ToSchema derives (utoipa)
    │   │
    │   ├── users/
    │   │   ├── mod.rs
    │   │   ├── router.rs              # /users/me, /users/me/avatar, /admin/users*
    │   │   ├── handler.rs
    │   │   ├── service.rs             # Profil, suppression de compte, upload avatar (cf. §3.1), modération des comptes
    │   │   ├── repository.rs          # users CRUD ; lit listing_media et owner_requests.identity_documents (suppression de compte)
    │   │   ├── model.rs
    │   │   └── dto.rs
    │   │
    │   ├── owner_requests/
    │   │   ├── mod.rs
    │   │   ├── router.rs              # POST /owner-requests, GET /users/me/owner-request
    │   │   ├── handler.rs
    │   │   ├── service.rs             # Soumission atomique, upload des pièces (cf. §3.1), revue admin
    │   │   ├── repository.rs          # owner_requests CRUD (incl. identity_data, identity_documents)
    │   │   ├── model.rs
    │   │   └── dto.rs
    │   │
    │   ├── listings/
    │   │   ├── mod.rs
    │   │   ├── router.rs              # /listings, /search, /users/me/listings, /admin/listings*
    │   │   ├── handler.rs
    │   │   ├── service.rs             # Validation, visibilité publique, publication, recherche, modération des biens
    │   │   ├── repository.rs          # Feed et recherche : une seule paire count/list (QueryBuilder)
    │   │   ├── model.rs
    │   │   └── dto.rs
    │   │
    │   ├── media/
    │   │   ├── mod.rs
    │   │   ├── router.rs              # /media/*, /listings/:id/cover, /listings/:id/media/order
    │   │   ├── handler.rs
    │   │   ├── service.rs             # Photos de listing : quota, cover, ordre, upload vers StorageProvider
    │   │   ├── repository.rs          # listing_media CRUD (seul module qui écrit dans cette table)
    │   │   ├── model.rs
    │   │   └── dto.rs
    │   │
    │   ├── notifications/
    │   │   ├── mod.rs
    │   │   ├── service.rs
    │   │   └── templates/
    │   │       ├── base.html          # gabarit commun (en-tête, carte, pied) des emails
    │   │       ├── otp.html
    │   │       ├── welcome.html
    │   │       ├── owner_request_received.html
    │   │       ├── owner_request_approved.html
    │   │       └── owner_request_rejected.html
    │   │
    │   ├── admin/
    │   │   ├── mod.rs
    │   │   ├── router.rs              # /admin/owner-requests* seulement
    │   │   └── handler.rs             # Délègue à owner_requests::service, pas de service propre
    │   │
    │   └── contact/
    │       ├── mod.rs
    │       ├── router.rs              # GET /listings/:id/contact
    │       ├── handler.rs             # Rôle seeker ou owner, puis service
    │       ├── service.rs             # Lecture, puis plafond de biens distincts par utilisateur (cf. §4.6)
    │       ├── repository.rs          # Une requête : listing public, owner actif, dernière demande owner approuvée
    │       └── dto.rs
    │
    └── shared/
        ├── mod.rs
        ├── errors.rs                  # AppError → réponse HTTP structurée
        ├── pagination.rs              # PaginatedResponse<T>
        ├── extractors.rs              # AuthUser, MaybeAuthUser (relisent is_active et role), AppJson, AppQuery, AppPath
        ├── rbac.rs                    # Contrôle de rôle (seeker/owner/admin), appelé dans les handlers
        ├── types.rs                   # NewType wrappers (UserId, ListingId...), valeurs de cache (AuthChallenge, RevealWindow)
        ├── validation.rs              # Règles de champs (400 ou 422 FieldErrors), normalize_email, place_filter, keyword_filter
        ├── file_validation.rs         # Magic bytes (infer) et tailles max, pour tous les uploads
        ├── image_processing.rs        # Ré-encodage des images publiques, dimensions des pièces d'identité
        ├── pii.rs                     # Adresse e-mail masquée pour les logs
        ├── storage_key.rs             # Seul constructeur des clés de storage (préfixes publics/privés)
        ├── media_order.rs             # Ordre d'affichage des photos (cover d'abord)
        ├── session_cookie.rs          # Attributs du cookie refresh_token
        ├── token_decoder.rs           # Trait de décodage du JWT utilisé par AuthUser
        └── crypto/
            ├── mod.rs
            ├── jwt.rs                 # Émission et vérification de l'access token
            ├── hashing.rs             # SHA-256 (refresh tokens, codes OTP)
            └── otp.rs                 # Code à 6 chiffres (CSPRNG)
```

La recherche n'a pas de module à elle : `GET /search` est servi par `listings`, qui partage avec le feed les filtres, la règle de visibilité et les deux requêtes SQL (cf. §4.4 et ARCHITECTURE.md ADR-12).

Les routes admin de modération vivent dans le module qui possède les données : `/admin/listings*` dans `listings`, `/admin/users*` dans `users` (cf. §4.7 et ARCHITECTURE.md ADR-13). Le module `admin` ne porte que `/admin/owner-requests*`, qu'il délègue à `owner_requests`.

### 1.2 Frontend

```
frontend/
├── package.json
├── package-lock.json
├── tsconfig.json                      # + tsconfig.app.json, tsconfig.node.json
├── vite.config.ts
├── eslint.config.js
├── index.html
├── .env.example
├── Dockerfile
├── compose-frontend.yml
├── nginx.conf
├── docs-frontend/
│   └── openapi.json                   # Écrit par backend/src/bin/gen_openapi.rs, versionné (détection de dérive en CI)
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    │
    ├── app/
    │   ├── router.tsx                 # Routes globales, une route lazy par page
    │   ├── providers.tsx              # QueryClientProvider, AuthProvider
    │   ├── RequireAuth.tsx            # Exige une session (refresh silencieux d'abord)
    │   ├── RequireOwner.tsx           # Rôle owner, imbriqué dans RequireAuth
    │   ├── RequireAdmin.tsx           # Rôle admin, imbriqué dans RequireAuth
    │   ├── ListingScreen.tsx          # /listings et /search : monte l'écran desktop ou mobile selon la largeur
    │   ├── blockPageZoom.ts           # iOS : annule le pincement de page (ignore user-scalable=no)
    │   └── layout/
    │       ├── RootLayout.tsx
    │       ├── AuthLayout.tsx
    │       ├── AdminLayout.tsx
    │       ├── MobileTopBar.tsx       # Sous lg : logo et retour (repli sur / ou /owner/listings)
    │       ├── MobileTabBar.tsx       # Sous lg : Accueil, Recherche, Publier, Mes biens, Compte
    │       ├── AccountSheet.tsx       # Panneau Compte : session, langue, liens du footer, installation
    │       ├── OfflineScreen.tsx      # Recouvre l'application hors ligne (monté dans App.tsx)
    │       ├── UpdatePrompt.tsx       # Bannière « nouvelle version » (monté dans App.tsx)
    │       ├── mobileNav.ts           # Onglet actif, sections principales, repli du retour
    │       ├── useScrollToTop.ts
    │       ├── useTouchContextMenuGuard.ts  # Pas de menu d'appui long au toucher
    │       └── useSuspendedRedirect.ts # Compte suspendu : purge des caches, retour à la connexion
    │
    ├── features/                      # Logique pure dans des .ts testés par un *.test.ts voisin (vitest)
    │   ├── auth/
    │   │   ├── components/
    │   │   │   ├── AuthFlow.tsx
    │   │   │   ├── OtpRequestForm.tsx
    │   │   │   ├── OtpVerifyForm.tsx
    │   │   │   ├── OtpCodeInput.tsx
    │   │   │   ├── RegistrationForm.tsx       # Affiché si is_new_user = true
    │   │   │   └── OwnerActivationModal.tsx
    │   │   ├── hooks/                 # useAuth, useOtpRequest, useOtpVerify, useRegister, useResumePendingSignIn
    │   │   ├── pendingOtp.ts          # Connexion en attente dans localStorage (§1.3)
    │   │   ├── AuthContext.tsx
    │   │   ├── tokenRole.ts
    │   │   ├── suspendedSignOut.ts    # État de navigation lu par AuthFlow après une suspension
    │   │   ├── constants.ts
    │   │   ├── api.ts
    │   │   └── index.ts
    │   │
    │   ├── home/                      # Page d'accueil (/)
    │   │   ├── assets/                    # Photos WebP, empaquetées par Vite
    │   │   ├── components/
    │   │   │   ├── HomePage.tsx               # Assemble les sections, titre et description de la page
    │   │   │   ├── MobileHomePage.tsx         # Accueil sous lg : recherche, villes, derniers biens
    │   │   │   ├── HeroSection.tsx
    │   │   │   ├── TrustStrip.tsx
    │   │   │   ├── LatestListingsSection.tsx  # Carrousel des 8 derniers biens disponibles
    │   │   │   ├── CitiesSection.tsx          # Liens vers /search par ville et par quartier
    │   │   │   ├── HowItWorksSection.tsx
    │   │   │   ├── UpcomingSection.tsx        # Vente, hôtels et services annoncés « Bientôt »
    │   │   │   ├── OwnerCallSection.tsx
    │   │   │   └── SectionHeading.tsx
    │   │   └── index.ts
    │   │
    │   ├── listings/
    │   │   ├── components/
    │   │   │   ├── ListingFeed.tsx            # Page /listings, feed public : grille de covers + filtres (ville, quartier, type, statut)
    │   │   │   ├── ListingCard.tsx
    │   │   │   ├── CompactListingCard.tsx     # Carte de la grille mobile
    │   │   │   ├── PhotoStrip.tsx             # Détail sous lg : photos à balayer, position
    │   │   │   ├── PhotoViewer.tsx            # Plein écran, zoom au pincement ; entrée d'historique, retour le ferme
    │   │   │   ├── ListingPrice.tsx
    │   │   │   ├── ListingDetail.tsx          # Détail public, ou vue owner avec OwnerBar
    │   │   │   ├── ListingNotFound.tsx
    │   │   │   ├── OwnerAvatar.tsx
    │   │   │   ├── OwnerBar.tsx               # Vue owner du détail : éditer, photos, publier un brouillon
    │   │   │   ├── ListingForm.tsx            # Création / édition
    │   │   │   ├── CreateListingPage.tsx
    │   │   │   ├── EditListingPage.tsx
    │   │   │   ├── ListingPhotosPage.tsx      # Upload, cover, ordre, suppression des photos
    │   │   │   ├── PhotoTile.tsx
    │   │   │   ├── DeletePhotoModal.tsx
    │   │   │   ├── ListingFeatureFields.tsx   # Pièces et équipements du formulaire, selon le type
    │   │   │   ├── ListingFeatures.tsx        # Caractéristiques de la page de détail, en 2 ou 3 colonnes
    │   │   │   ├── PublishListingAction.tsx
    │   │   │   ├── DeleteListingAction.tsx
    │   │   │   ├── ListingStatusControl.tsx
    │   │   │   ├── ListingStatusSwitch.tsx        # Interrupteur partagé avec le back-office
    │   │   │   ├── OwnerListings.tsx          # « Mon espace » (GET /users/me/listings)
    │   │   │   └── OwnerListingRow.tsx        # Statut et suppression d'un bien
    │   │   ├── hooks/                 # useListings, useOwnerListings, useCreateListing, useUpdateListing,
    │   │   │                          # useUpdateListingStatus, usePublishListing, useDeleteListing,
    │   │   │                          # useListingPhotoMutations
    │   │   ├── feedFilters.ts
    │   │   ├── labels.ts
    │   │   ├── listingFormValidation.ts
    │   │   ├── listingFeatures.ts         # Champs proposés pour chaque type de bien
    │   │   ├── listingVisibility.ts
    │   │   ├── listingPublication.ts
    │   │   ├── listingDeletion.ts
    │   │   ├── listingPhotos.ts
    │   │   ├── photoOrder.ts
    │   │   ├── photoZoom.ts               # Échelle et déplacement de la visionneuse
    │   │   ├── ownerListingsCache.ts
    │   │   ├── removeOwnerScopedQueries.ts
    │   │   ├── invalidatePublicListingQueries.ts
    │   │   ├── api.ts
    │   │   └── index.ts
    │   │
    │   ├── search/                    # Page /search (MH-64-FE, MH-65, MH-67)
    │   │   ├── components/
    │   │   │   ├── SearchPage.tsx             # Mot-clé, filtres et résultats, tout l'état dans l'URL
    │   │   │   ├── MobileListingScreen.tsx    # Feed et recherche sous lg : puces, panneau de filtres, défilement continu
    │   │   │   ├── SearchBar.tsx
    │   │   │   ├── FilterPanel.tsx            # Cases à cocher type et statut, ville, quartier, prix
    │   │   │   └── PriceRangeFilter.tsx       # Curseur double et champs min/max, en XAF
    │   │   ├── hooks/
    │   │   │   └── useSearch.ts               # Clé ["listings", "search", params]
    │   │   ├── searchCriteria.ts              # URL ↔ critères ↔ paramètres d'API
    │   │   ├── priceRange.ts
    │   │   ├── api.ts
    │   │   └── index.ts
    │   │
    │   ├── profile/
    │   │   ├── components/
    │   │   │   ├── ProfileForm.tsx
    │   │   │   ├── AvatarUpload.tsx           # Upload / remplacement de l'avatar
    │   │   │   ├── OwnerRequestStatusBlock.tsx
    │   │   │   └── DeleteAccountSection.tsx
    │   │   ├── hooks/                 # useProfile, useUpdateProfile, useUploadAvatar, useDeleteAccount
    │   │   ├── profileValidation.ts
    │   │   ├── avatarValidation.ts
    │   │   ├── api.ts
    │   │   └── index.ts
    │   │
    │   ├── owner-request/
    │   │   ├── components/
    │   │   │   ├── BecomeOwnerPage.tsx        # Guide /become-owner : étapes et documents à fournir
    │   │   │   ├── OwnerRequestForm.tsx       # Submit unique : phone + identité + documents
    │   │   │   └── OwnerRequestStatus.tsx
    │   │   ├── hooks/                 # useSubmitOwnerRequest, useOwnerRequestStatus
    │   │   ├── ownerRequestValidation.ts
    │   │   ├── publishPath.ts             # Destination de « Publier »
    │   │   ├── ownerRequestStatusView.ts
    │   │   ├── api.ts
    │   │   └── index.ts
    │   │
    │   ├── admin/
    │   │   ├── components/
    │   │   │   ├── OwnerRequestQueueList.tsx
    │   │   │   ├── OwnerRequestDetail.tsx
    │   │   │   ├── DocumentViewer.tsx
    │   │   │   ├── AdminListingsPage.tsx      # /admin/listings : filtres dans l'URL
    │   │   │   ├── AdminListingRow.tsx        # Visibilité, statut, suppression d'un bien
    │   │   │   ├── AdminDeleteListingAction.tsx
    │   │   │   ├── AdminUsersPage.tsx         # /admin/users : recherche et filtres dans l'URL
    │   │   │   ├── AdminUsersSearch.tsx
    │   │   │   ├── AdminUserRow.tsx           # Rôle, état et actions d'un compte
    │   │   │   ├── AccountStateAction.tsx     # Suspendre / réactiver
    │   │   │   ├── RevokeOwnerAction.tsx      # Retirer le rôle owner
    │   │   │   └── DeleteUserAction.tsx
    │   │   ├── hooks/                 # useOwnerRequestQueue, useOwnerRequestDetail,
    │   │   │                          # useOwnerRequestDocument, useReviewOwnerRequest,
    │   │   │                          # useAdminListings, useUpdateAdminListingStatus, useDeleteAdminListing,
    │   │   │                          # useAdminUsers, useUpdateAdminUserState, useRevokeOwnerRole,
    │   │   │                          # useDeleteAdminUser
    │   │   ├── adminListingsCriteria.ts       # URL ↔ filtres de /admin/listings
    │   │   ├── adminListingVisibilityBadge.ts
    │   │   ├── adminUsersCriteria.ts          # URL ↔ filtres de /admin/users
    │   │   ├── adminUserBadges.ts
    │   │   ├── ownerRequestStatusBadge.ts
    │   │   ├── reviewErrorMessage.ts
    │   │   ├── api.ts
    │   │   └── index.ts
    │   │
    │   └── contact/                   # Révélation des numéros de l'owner sur le détail d'un bien (MH-69-FE)
    │       ├── components/
    │       │   ├── ContactReveal.tsx          # « Sign in to contact » ou « Contact the owner », erreurs 404/429
    │       │   └── PhoneNumber.tsx            # Un numéro : liens tel: et WhatsApp, copie
    │       ├── hooks/
    │       │   └── useListingContact.ts       # Clé ["listing-contact", id], appel au clic seulement
    │       ├── contactError.ts
    │       ├── phoneLinks.ts
    │       ├── api.ts                         # + removeContactQueries, appelé à la déconnexion
    │       └── index.ts
    │
    └── shared/
        ├── components/
        │   ├── index.ts
        │   ├── Alert.tsx
        │   ├── Badge.tsx
        │   ├── Button.tsx
        │   ├── buttonClasses.ts
        │   ├── Card.tsx
        │   ├── Checkbox.tsx           # Case native dans son <label> (MH-64-FE), réutilisée par les filtres
        │   ├── DimensionRule.tsx
        │   ├── EmptyState.tsx
        │   ├── FileDropzone.tsx
        │   ├── FormField.tsx
        │   ├── Input.tsx
        │   ├── Modal.tsx
        │   ├── OwnerFilterChip.tsx    # Puce du filtre owner_id, retirable (recherche et back-office)
        │   ├── Pagination.tsx
        │   ├── Select.tsx
        │   ├── SiteFooter.tsx
        │   ├── SiteHeader.tsx
        │   ├── SiteNav.tsx            # Méga-menu du header et sa version mobile
        │   ├── Skeleton.tsx
        │   ├── Spinner.tsx
        │   ├── TextArea.tsx
        │   └── Toast.tsx
        ├── hooks/
        │   ├── useCountdown.ts
        │   ├── useDebouncedUrlDraft.ts # Brouillon d'un texte porté par l'URL, validé après une pause de frappe
        │   ├── useDebouncedValue.ts   # + TEXT_FILTER_DEBOUNCE_MS, partagé par le feed et la recherche
        │   ├── useFooterColumns.ts    # Liens du footer, repris dans le panneau Compte
        │   ├── useInstallPrompt.ts    # Invite d'installation du navigateur
        │   ├── useIsDesktop.ts        # Seuil lg (64rem)
        │   ├── useOnline.ts           # État de la connexion, pour l'écran hors ligne
        │   ├── useLoginPath.ts        # Lien de connexion qui ramène à la page courante (MH-70)
        │   ├── usePagination.ts
        │   └── useUrlDraft.ts         # Brouillon éditable d'une valeur portée par l'URL
        ├── api/
        │   ├── client.ts              # Instance fetch (base URL, headers, refresh, paramètres répétés)
        │   ├── constants.ts           # Bornes de champs alignées sur backend/src/shared/validation.rs
        │   └── types.ts               # Auto-généré par openapi-typescript — ne pas éditer (gitignore)
        └── utils/
            ├── cn.ts
            ├── format.ts
            ├── imageFileCheck.ts
            ├── installMode.ts         # Invite, étapes iOS ou rien
            ├── mediaUrl.ts
            ├── ownerFilter.ts
            ├── pageParam.ts
            ├── paginatedRows.ts
            ├── pagination.ts
            ├── companyInfo.ts         # Coordonnées affichées sur la page Contact et dans le footer
            ├── searchPath.ts          # Liens vers /search avec filtres
            ├── siteLinks.ts           # Villes, types et routes mis en avant (accueil, menu, footer)
            ├── returnTo.ts            # Paramètre ?redirect= de /login, limité aux chemins internes (MH-70)
            └── uuid.ts
```

### 1.3 Application installable et interface mobile

Sous `lg` (1024 px), `useIsDesktop` choisit l'écran mobile : seul celui-ci est monté, l'autre ne charge rien. Une liste filtrée ouvre `/search?…`, donc un lien partagé fonctionne à toute largeur. Les cartes chargent `cover_card_url`, à défaut `cover_photo_url` (`cardImageUrl`).

**PWA (`vite-plugin-pwa`, `vite.config.ts`)**

| Élément | Règle |
| ------- | ----- |
| Service worker | `generateSW`, `registerType: "prompt"`, enregistré par `useRegisterSW` (`UpdatePrompt`) : bannière « nouvelle version » qu'on peut fermer, rechargement seulement si l'utilisateur accepte. Une nouvelle version est recherchée à chaque retour sur l'application |
| Manifeste | Nom « My House », `standalone`, `theme_color` `#16233d`, `background_color` `#f4f5f2`, icônes 192, 512 et maskable 512 ; `apple-touch-icon` et balises iOS dans `index.html`, barre d'état `default` (le texte blanc de `black-translucent` serait illisible sur la barre haute blanche) |
| Précache | Shell seulement (`js`, `css`, `html`, `svg`, `woff2`) ; `navigateFallback` sur `index.html`, sauf `/api/`, `/media/` et `/health` |
| Cache à l'exécution | `/media/listings/*` de la même origine uniquement : `CacheFirst`, cache `listing-photos`, 150 entrées et 30 jours au plus, `purgeOnQuotaError`, statut `200` seul. Aucune réponse de l'API |
| Hors ligne | `OfflineScreen`, monté dans `App.tsx` pour tous les layouts (back-office compris) : « Aucune connexion » et « Réessayer » par-dessus la page, qui reste montée, donc la saisie est conservée. Réessayer recharge si l'application a démarré hors ligne, sinon relance les requêtes actives. Limite : `navigator.onLine` reste vrai sur un Wi-Fi sans accès à Internet |
| Police | Archivo auto-hébergée (`@fontsource-variable/archivo/wdth.css`, famille `Archivo Variable`), aucune requête vers Google Fonts |
| Installation | Entrée du panneau Compte (`installMode`), masquée en mode `standalone` : invite du navigateur quand il émet `beforeinstallprompt`, sinon sur iOS et iPadOS les étapes à suivre, sinon rien |

**Zoom et écran tactile** : `index.html` pose `maximum-scale=1, user-scalable=no, viewport-fit=cover` et `translate="no"` ; `index.css` pose `touch-action: pan-x pan-y`, les champs en 16 px et la sélection limitée aux champs et à `.selectable` (`pointer: coarse`).

**Connexion en attente** (`localStorage`, clé `mh.pendingOtp`)

```json
{ "email": "…", "expiresAt": 1767225600000, "redirect": "/listings/…" }
```

Écrite à chaque demande de code. Échéance : 10 min, constante du frontend (`OTP_TTL_MS`) qui reprend la valeur par défaut de `OTP_TTL_SECONDS` côté backend et ne suit pas une valeur modifiée. Jamais le code ni le ticket d'inscription. Au premier chargement, une entrée valide ramène un visiteur anonyme à l'écran du code, quel que soit le point d'entrée hors back-office. Effacée à la connexion, au changement d'adresse ou à l'échéance. Un stockage bloqué fait seulement perdre la reprise.

---

## 2. Modèle de Données

### 2.1 Schéma Relationnel

```
users ──< refresh_tokens
users ──< owner_requests >── users (reviewed_by)
users ──< listings
listings ──< listing_media
```

### 2.2 DDL Complet

```sql
-- ============================================================
-- Extensions
-- ============================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- ============================================================
-- Enums
-- ============================================================
CREATE TYPE user_role             AS ENUM ('seeker', 'owner', 'admin');
CREATE TYPE owner_request_status  AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE listing_type          AS ENUM ('apartment', 'studio', 'house', 'room', 'villa', 'other');
CREATE TYPE listing_status        AS ENUM ('available', 'unavailable');
CREATE TYPE listing_amenity       AS ENUM ('furnished', 'modern', 'kitchenette', 'fence', 'parking');  -- Migration 20261220180000

-- ============================================================
-- users
-- ============================================================
CREATE TABLE users (
    id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    email       VARCHAR(255) NOT NULL UNIQUE,
    role        user_role   NOT NULL DEFAULT 'seeker',
    first_name  VARCHAR(100),
    last_name   VARCHAR(100),
    phone       VARCHAR(30),           -- Obligatoire hors admin (contrainte ci-dessous)
    avatar_url  VARCHAR(500),
    is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migration 20260830120000. Les colonnes restent nullable pour le rôle admin,
-- bootstrappé depuis un email seul. NOT VALID : les comptes email-seul créés
-- par l'ancien flux sont grandfathered.
ALTER TABLE users
  ADD CONSTRAINT users_profile_complete_for_non_admin
  CHECK (role = 'admin' OR (last_name IS NOT NULL AND phone IS NOT NULL))
  NOT VALID;

-- Migration 20261115114340. L'e-mail est stocké sans espaces autour et en
-- minuscules : UNIQUE(email) refuse donc la même adresse dans une autre casse.
ALTER TABLE users
  ADD CONSTRAINT users_email_canonical CHECK (email = lower(btrim(email)));

-- ============================================================
-- refresh_tokens
-- ============================================================
CREATE TABLE refresh_tokens (
    id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(255) NOT NULL,
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked_at      TIMESTAMPTZ,                                   -- NULL = actif
    replaced_by_id  UUID        REFERENCES refresh_tokens(id) ON DELETE SET NULL, -- chaîne de rotation
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash    ON refresh_tokens(token_hash);
CREATE INDEX idx_refresh_tokens_replaced_by_id ON refresh_tokens(replaced_by_id); -- migration 20261115130252

-- ============================================================
-- owner_requests
-- ============================================================
CREATE TABLE owner_requests (
    id                  UUID                 PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID                 NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    phone               VARCHAR(30)          NOT NULL,
    secondary_phone     VARCHAR(30),                                -- ajouté par MH-45-BE, nullable, propre à la demande (jamais recopié sur users.phone)
    identity_data       JSONB                NOT NULL,             -- ex: { "full_name", "id_number", "id_type" }
    identity_documents  JSONB                NOT NULL DEFAULT '[]', -- [{ "storage_key", "original_filename" }]
    status              owner_request_status NOT NULL DEFAULT 'pending',
    admin_note          TEXT,
    reviewed_by         UUID                 REFERENCES users(id),
    reviewed_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ          NOT NULL DEFAULT NOW()
);

-- Un seul request actif (pending) par user à la fois
CREATE UNIQUE INDEX idx_owner_requests_one_pending
    ON owner_requests(user_id) WHERE status = 'pending';

CREATE INDEX idx_owner_requests_status ON owner_requests(status);

-- ============================================================
-- listings
-- ============================================================
CREATE TABLE listings (
    id            UUID           PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id      UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title         VARCHAR(255)   NOT NULL,
    description   TEXT           NOT NULL,
    type          listing_type   NOT NULL,
    status        listing_status NOT NULL DEFAULT 'available',
    city          VARCHAR(100)   NOT NULL,
    neighborhood  VARCHAR(100),
    price         NUMERIC(12,2)  NOT NULL,   -- Par nuit si meublé, sinon par mois ; entier en entrée d'API
    currency      CHAR(3)        NOT NULL,   -- ISO 4217 ; toujours 'XAF' au MVP, écrit par le repository
    surface_m2    INTEGER,
    rooms         INTEGER,       -- Nombre total de pièces ; plus demandé par le formulaire
    bedrooms      INTEGER,       -- Migration 20261220180000, comme les quatre colonnes suivantes
    living_rooms  INTEGER,
    showers       INTEGER,
    kitchens      INTEGER,
    amenities     listing_amenity[] NOT NULL DEFAULT '{}',
    search_vector TSVECTOR,
    published_at  TIMESTAMPTZ,   -- Migration 20260927094513. NULL = brouillon ; visibilité publique : cf. §4.3
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_listings_search ON listings USING GIN(search_vector);
CREATE INDEX idx_listings_owner  ON listings(owner_id);
CREATE INDEX idx_listings_city   ON listings(city);
CREATE INDEX idx_listings_status ON listings(status);
CREATE INDEX idx_listings_type   ON listings(type);

-- unaccent() est STABLE : il ne peut pas servir dans une expression d'index.
-- Ce wrapper fige le dictionnaire "unaccent" et se déclare IMMUTABLE.
CREATE OR REPLACE FUNCTION immutable_unaccent(text)
    RETURNS text
    LANGUAGE sql
    IMMUTABLE
    PARALLEL SAFE
    STRICT
AS $$
    SELECT unaccent('unaccent', $1)
$$;

-- Filtre city : égalité sans casse ni accents (cf. §4.3). Le filtre neighborhood
-- utilise la même expression, sans index dédié.
CREATE INDEX idx_listings_city_normalized ON listings(lower(immutable_unaccent(city)));

-- ============================================================
-- listing_media
-- ============================================================
CREATE TABLE listing_media (
    id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    listing_id  UUID        NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    storage_key VARCHAR(500) NOT NULL,    -- Chemin interne au storage (filesystem MVP / S3 V2)
    url         VARCHAR(1000) NOT NULL,   -- URL publique permanente, jamais pré-signée/expirante
    card_storage_key TEXT,                -- Version carte (800 px max) ; NULL sur une photo antérieure
    card_url    TEXT,                     -- NULL : le client affiche `url`
    is_cover    BOOLEAN     NOT NULL DEFAULT FALSE,
    position    SMALLINT    NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_listing_media_listing ON listing_media(listing_id);

-- Une seule cover photo par listing
CREATE UNIQUE INDEX idx_listing_media_one_cover
    ON listing_media(listing_id) WHERE is_cover = TRUE;

-- ============================================================
-- Triggers
-- ============================================================

-- search_vector : mis à jour à chaque INSERT/UPDATE sur listings
-- Inclut le nom de l'owner (pondéré B) pour permettre la recherche par propriétaire,
-- et le libellé du type en français puis en anglais (pondéré B, migration
-- 20261024053122, MH-66) : le mot affiché dans l'interface retrouve le bien.
-- studio et villa s'écrivent pareil dans les deux langues.
CREATE OR REPLACE FUNCTION fn_update_listing_search_vector()
RETURNS TRIGGER AS $$
DECLARE
    v_owner_name TEXT;
    v_type_label TEXT;
BEGIN
    SELECT COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')
        INTO v_owner_name
        FROM users WHERE id = NEW.owner_id;

    v_type_label := CASE NEW.type
        WHEN 'apartment' THEN 'appartement apartment'
        WHEN 'studio'    THEN 'studio'
        WHEN 'house'     THEN 'maison house'
        WHEN 'room'      THEN 'chambre room'
        WHEN 'villa'     THEN 'villa'
        WHEN 'other'     THEN 'autre other'
    END;

    NEW.search_vector :=
        setweight(to_tsvector('french', unaccent(COALESCE(NEW.title, ''))),        'A') ||
        setweight(to_tsvector('french', unaccent(COALESCE(NEW.city, ''))),          'B') ||
        setweight(to_tsvector('french', unaccent(COALESCE(NEW.neighborhood, ''))),  'B') ||
        setweight(to_tsvector('french', unaccent(COALESCE(v_owner_name, ''))),      'B') ||
        setweight(to_tsvector('french', unaccent(COALESCE(v_type_label, ''))),      'B') ||
        setweight(to_tsvector('french', unaccent(COALESCE(NEW.description, ''))),   'C');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_listings_search_vector
    BEFORE INSERT OR UPDATE ON listings
    FOR EACH ROW EXECUTE FUNCTION fn_update_listing_search_vector();

-- Cascade : si le nom de l'owner est modifié, invalide les search_vector
-- de ses listings (le trigger tg_listings_search_vector les recalcule au prochain UPDATE)
CREATE OR REPLACE FUNCTION fn_cascade_owner_name_to_listings()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.first_name IS DISTINCT FROM NEW.first_name
    OR OLD.last_name  IS DISTINCT FROM NEW.last_name THEN
        UPDATE listings SET updated_at = NOW()
        WHERE owner_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_users_cascade_search
    AFTER UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION fn_cascade_owner_name_to_listings();

-- updated_at automatique
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER tg_listings_updated_at
    BEFORE UPDATE ON listings
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER tg_owner_requests_updated_at
    BEFORE UPDATE ON owner_requests
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
```

### 2.3 Notes de Conception

| Décision                                 | Détail                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------ |
| `users.first_name` nullable             | Facultatif — certaines personnes n'ont qu'un nom                                  |
| `users.last_name / phone` nullable en DDL | Rendus obligatoires hors admin par `users_profile_complete_for_non_admin` ; la colonne reste nullable pour le bootstrap admin |
| `users.email` canonique                 | Le backend normalise chaque adresse avant de la lire ou de l'écrire : espaces retirés, minuscules, ASCII seulement, 254 caractères au plus. `users_email_canonical` impose cette forme en base |
| OTP non stocké en DB                     | Géré exclusivement dans moka (in-memory, TTL 10 min)                               |
| `storage_key` vs `url`                | `storage_key` = chemin interne pérenne. `url` = URL recalculable depuis la clé |
| `is_cover` index partiel unique         | PostgreSQL garantit l'unicité de la cover sans contrainte applicative               |
| `owner_requests` index partiel          | Bloque un second `pending` sans empêcher plusieurs demandes historiques           |
| `identity_documents` JSONB              | Tableau de références storage — accès restreint admin, jamais exposé en statique (cf. ARCHITECTURE.md §7.3) |
| `listings.published_at` nullable        | `NULL` = brouillon. La publication pose la date une fois, sans retour arrière au MVP. Les biens antérieurs à la colonne ont été rétro-remplis avec `created_at` |
| `listings.currency` sans défaut         | Le repository écrit toujours `XAF` ; l'API ne l'expose pas, tous les prix sont en XAF au MVP |
| Libellés de type dans `search_vector`  | Français et anglais, pour que « apartment » comme « appartement » trouvent le bien. Changer la liste demande une migration qui réindexe |
| `refresh_tokens.revoked_at` / `replaced_by_id` | Supportent la rotation : un refresh consomme le token courant et chaîne vers le nouveau. Réutilisation d'un token `revoked_at IS NOT NULL` ⇒ révocation de tous les tokens du `user_id`. Rétention : chaque rotation purge les tokens du même `user_id` expirés depuis plus de 30 jours. Un token purgé puis rejoué reçoit `401` sans révoquer la famille, ce qui n'arrive qu'après la fin de sa durée de vie |

---

## 3. Abstraction Storage

### 3.1 Trait `StorageProvider`

```
infra/storage/
├── provider.rs     # trait StorageProvider
├── local_fs.rs     # impl LocalFsStorage  (STORAGE_PROVIDER=local — MVP)
└── mod.rs          # fn build_storage_provider() → Arc<dyn StorageProvider>
                     # Seule la valeur local est acceptée au MVP ; AwsS3Storage arrive en V2
```

**Interface :**

```rust
// provider.rs
#[async_trait]
pub trait StorageProvider: Send + Sync {
    async fn upload(&self, key: &str, data: Bytes, content_type: &str) -> Result<String, AppError>;
    async fn read(&self, key: &str) -> Result<Bytes, AppError>;        // requis pour les documents privés (owner_requests)
    async fn delete(&self, key: &str) -> Result<(), AppError>;
    async fn presigned_url(&self, key: &str, expires_in: Duration) -> Result<String, AppError>; // non implémenté pour LocalFsStorage (MVP)
}
```

**Convention de nommage des clés :**

```
listings/{listing_id}/{uuid}.{ext}        — public, servi en statique par nginx
avatars/{user_id}/{uuid}.{ext}            — public, servi en statique par nginx
owner-requests/{request_id}/{uuid}.{ext}  — privé, jamais exposé en statique (lecture via read(), admin uniquement)
```

**`LocalFsStorage` (MVP) :** écrit sous `LOCAL_STORAGE_PATH` (volume Docker `storage_data`). Le nom de fichier est toujours généré côté serveur (UUID) — jamais dérivé du nom fourni par le client, pour éliminer tout risque de path traversal. `upload()` retourne une URL calculée à partir de `PUBLIC_MEDIA_BASE_URL` + clé pour les préfixes publics ; pour `owner-requests/*`, aucune URL publique n'est générée — seule la clé est stockée, lue via `read()`.

**Injection :**
`Arc<dyn StorageProvider>` est stocké dans `AppState` et injecté dans les handlers via l'extracteur Axum `State<AppState>`.

**Appelants :** trois services écrivent dans le storage, chacun pour son propre domaine. Aucun ne passe par un autre module ; ils partagent deux helpers de `shared/`.

| Upload | Service | Validation | Clé |
| ------ | ------- | ---------- | --- |
| Photo de listing (`POST /media/upload`) | `media::service::upload` | `validate_image`, 5 MB, puis ré-encodage | `listing_media_keys` |
| Avatar (`POST /users/me/avatar`) | `users::service::replace_avatar` | `validate_image`, 5 MB, puis ré-encodage | `avatar_key` |
| Pièces d'identité (`POST /owner-requests`) | `owner_requests::service::submit` | Un PDF (`validate_pdf`, 3 MB) ou deux images recto/verso (`validate_image`, 5 MB chacune, dimensions contrôlées) | `owner_request_document_key` |

`shared::file_validation` contrôle les magic bytes (crate `infer`) et la taille. `shared::storage_key` est le seul endroit qui construit une clé : il impose le préfixe public ou privé et génère le nom de fichier (UUID). `media::service` ne gère que les photos de listing, et reste le seul module qui écrit dans `listing_media`.

Les photos de biens et les avatars passent ensuite par `shared::image_processing`, qui les décode puis les ré-encode avant l'envoi au storage. Le fichier stocké ne contient que les pixels : aucune métadonnée (la position GPS de l'EXIF comprise) ni contenu ajouté à l'image. La rotation EXIF est appliquée aux pixels. JPEG reste JPEG (qualité 85) et PNG reste PNG ; WebP devient JPEG, ou PNG s'il a de la transparence. Un avatar dont un côté dépasse 512 px est réduit pour tenir dans 512×512, proportions conservées ; une image plus petite n'est pas agrandie. Une photo de bien est stockée à 2048 px au plus sur son grand côté, avec une version carte de 800 px au plus (`{uuid}_card.{ext}` dans le même dossier), produites par un seul décodage. Une image de plus de 8000 px de côté, ou dont le décodage demanderait plus de 256 MiB, reçoit `422 INVALID_FILE`. Deux ré-encodages tournent au plus en même temps. Les pièces d'identité gardent leurs octets d'origine : seules les dimensions lues dans l'en-tête sont contrôlées.

Après la suppression d'un fichier, `LocalFsStorage` retire les répertoires devenus vides, sans jamais retirer la racine du storage.

L'ordre des écritures protège la base contre une URL morte. L'avatar est écrit, puis `users.avatar_url` est remplacée sous verrou de la ligne, qui rend l'ancienne URL, puis l'ancien fichier est supprimé en best-effort. Si le compte n'existe plus, le fichier qui vient d'être écrit est supprimé. Pour une demande owner, toutes les pièces sont validées en mémoire, puis envoyées au storage, puis la ligne `owner_requests` est insérée ; un échec à l'une des deux dernières étapes supprime les pièces déjà envoyées.

---

## 3bis. Stack de Notification

Vue bout-en-bout du chemin d'une notification, de l'événement déclencheur jusqu'à la boîte mail de l'utilisateur. Cette section consolide ce qui était implicite dans `modules/notifications/` et clarifie ce qui est **in** vs **hors** périmètre MVP.

### 3bis.1 Chaîne technique (MVP)

```
Événement métier (ex: owner_request créée)
   → Handler du module concerné (ex: users::handler)
   → Service du module (ex: users::service) déclenche l'envoi
   → notifications::service::send_xxx_email(...)
   → Rendu du template HTML (modules/notifications/templates/*.html)
   → infra/mailer.rs (client SMTP — crate lettre)
   → Relais SMTP configuré (SMTP_HOST / SMTP_PORT / SMTP_SECURITY / SMTP_USERNAME / SMTP_PASSWORD / SMTP_FROM)
   → Boîte mail du destinataire
```

**Caractéristiques MVP :**

| Aspect | Détail |
| --- | --- |
| Transport | SMTP uniquement (`lettre`), vers n'importe quel relais conforme aux standards. Authentification (`SMTP_USERNAME`/`SMTP_PASSWORD`) et chiffrement (`SMTP_SECURITY` : `none` \| `starttls` \| `tls`) inclus au MVP (MH-113). Changer de relais ne demande qu'un changement de variables d'environnement. Identifiants obligatoires en staging/production, et alors `SMTP_SECURITY` ≠ `none`. Pas de SDK fournisseur ni d'API transactionnelle HTTP (cf. §3bis.3, R-03 ARCHITECTURE.md) |
| Synchronicité | Envoi en tâche de fond (`tokio::spawn`) : la requête qui le déclenche n'attend pas le relais. Connexion limitée à 10 s, envoi complet à 30 s. Pas de file d'attente persistante ni de retry automatique |
| Échec d'envoi | Un échec SMTP **ne fait pas échouer** la requête métier (ex: `POST /owner-requests` reste `201` même si l'email de notification admin échoue) — l'envoi est best-effort, journalisé via `tracing`, jamais bloquant pour l'écriture DB. Les logs masquent l'adresse du destinataire (`shared::pii`) ; le message d'erreur renvoyé par le relais est journalisé tel quel et peut la contenir |
| Notification in-app | **Aucune** au MVP — pas de table `notifications`, pas d'endpoint de liste, pas de badge. Le seul canal est l'email. L'admin consulte l'état des demandes directement via `GET /admin/owner-requests?status=pending` (pas de flux de notifications séparé) |
| Rappel planifié (LIST-03) | **Hors scope MVP** — cf. ARCHITECTURE.md §6.2 et R-10. Aucune tâche planifiée n'existe dans le binaire backend au MVP |

### 3bis.2 Événements déclencheurs (MVP)

| Événement | Déclenché par | Destinataire | Template |
| --- | --- | --- | --- |
| Envoi OTP | `POST /auth/otp/request` | Utilisateur | `otp.html` |
| Bienvenue (nouveau compte) | `POST /auth/register` (après COMMIT)      | Utilisateur | `welcome.html` |
| Nouvelle demande owner | `POST /owner-requests` | Admin (email fixe, configuré) | `owner_request_received.html` |
| Demande owner approuvée | `PATCH /admin/owner-requests/:id` (approved) | Utilisateur | `owner_request_approved.html` |
| Demande owner rejetée | `PATCH /admin/owner-requests/:id` (rejected) | Utilisateur | `owner_request_rejected.html` |

**Note — email admin fixe :** l'admin étant unique au MVP (cf. ARCHITECTURE.md §8.1), l'adresse destinataire des notifications admin (`owner_request_received.html`) est une variable de configuration (`ADMIN_NOTIFICATION_EMAIL`) plutôt qu'une requête dynamique sur la table `users` — il n'existe qu'un seul destinataire possible. À faire évoluer en V2 avec le rôle superviseur (notification à tous les superviseurs actifs).

### 3bis.3 Hors scope MVP (déféré V2)

- Notifications in-app (table, endpoint, badge de lecture)
- Notifications push (FCM/APNs)
- File d'attente / retry automatique sur échec d'envoi
- Rappel mensuel de disponibilité (LIST-03) — tâche planifiée
- SDK fournisseur ou API transactionnelle HTTP (SES/Postmark) — SMTP direct au MVP, relais authentifié/TLS compris (cf. §3bis.1)

---

## 4. Contrat API

### Préfixe global : `/api/v1`

**Format de réponse — Succès :**

```json
{ "data": { ... } }
{ "data": [...], "pagination": { "page": 1, "per_page": 20, "total": 143, "total_pages": 8 } }
```

**Format de réponse — Erreur :**

```json
{ "error": { "code": "LISTING_NOT_FOUND", "message": "...", "status": 404 } }
```

**Erreurs communes à toutes les routes :**

| Code | Cas |
| ---- | --- |
| `400` | `INVALID_PATH_PARAM` : paramètre de chemin invalide, un UUID mal formé par exemple. `BAD_REQUEST` : corps JSON illisible |
| `408` | `REQUEST_TIMEOUT` : requête non terminée en 10 minutes |
| `413` | `PAYLOAD_TOO_LARGE` : corps au-delà de la limite de la route |
| `429` | `RATE_LIMITED` : limite générique par IP (`RATE_LIMIT_*`, cf. §8) |

Le serveur coupe une connexion qui n'a pas fini d'envoyer ses en-têtes en 30 s. Un corps qui n'envoie plus rien pendant 30 s reçoit `400`. Devant le backend, nginx refuse un corps de plus de 11 Mo avec une page `413` hors enveloppe (cf. §7.3).

Les noms et la note admin refusent tout caractère de contrôle avec `400 BAD_REQUEST`. La note accepte seulement le retour à la ligne et la tabulation.

Les téléphones (`phone`, `secondary_phone`) sont limités au Cameroun. Le serveur retire tous les espaces, exige `+237` suivi de 9 chiffres commençant par 2 ou 6, et enregistre la valeur sans espaces. Sinon : `422 VALIDATION_FAILED` sur le champ concerné. Un `secondary_phone` absent ou vide est accepté.

---

### 4.0 Health Check

| Méthode | Endpoint  | Auth | Description                                          |
| -------- | --------- | ---- | ----------------------------------------------------- |
| `GET`  | `/health` | Non  | Hors `/api/v1`. Vérifie la connectivité PostgreSQL. |

```json
// Response 200
{ "status": "ok" }

// Response 503 — DB inaccessible
{ "status": "unavailable" }
```

---

### 4.1 Auth

| Méthode | Endpoint              | Auth | Description                                                                                                   |
| -------- | --------------------- | ---- | ------------------------------------------------------------------------------------------------------------- |
| `POST` | `/auth/otp/request` | Non  | Envoie un OTP. Gère login et inscription selon si l'email est connu.                                         |
| `POST` | `/auth/otp/verify`  | Non  | Vérifie le code. **Ne crée aucun compte.** Email connu → `{ is_new_user: false, access_token }` + cookie `refresh_token`. Email inconnu → `{ is_new_user: true, registration_ticket }`, sans cookie. Compte suspendu → `401 ACCOUNT_SUSPENDED`. |
| `POST` | `/auth/register`    | Non  | Consomme le `registration_ticket` (usage unique, TTL 10 min) et crée `users` + `refresh_tokens` en **une transaction**. Retourne `{ access_token }` + cookie `refresh_token`. |
| `POST` | `/auth/refresh`     | Cookie | Lit le refresh token du cookie, **révoque l'ancien et en émet un nouveau** (rotation). Renvoie `{ access_token }` + cookie mis à jour. Réutilisation d'un token déjà révoqué → 401 et révocation de toute la famille. Compte suspendu → `401 ACCOUNT_SUSPENDED` et cookie effacé. |
| `POST` | `/auth/logout`      | JWT  | Révoque le refresh token courant et efface le cookie.                                                          |

**`POST /auth/otp/request`**

```json
// Request
{ "email": "user@example.com" }

// Response 200
{ "data": { "message": "Code envoyé" } }

// Response 422 — adresse invalide
{ "error": { "code": "VALIDATION_FAILED", "message": "...", "status": 422, "fields": [{ "field": "email", "message": "email is not a valid address." }] } }

// Response 429 — rate limit, avec un en-tête Retry-After
{ "error": { "code": "OTP_RATE_LIMITED", "message": "Veuillez attendre avant de demander un nouveau code.", "status": 429 } }
```

L'adresse est normalisée avant tout traitement : espaces retirés, minuscules, ASCII seulement, 254 caractères au plus. `/auth/otp/verify` refuse une adresse invalide avec `401 OTP_INVALID`.

Entre deux demandes pour la même adresse, le délai vaut `OTP_RATE_LIMIT_SECONDS`. Il double pour chaque code dont les `OTP_MAX_ATTEMPTS` essais ont été consommés, jusqu'à 5 minutes. Le compteur d'essais est gardé 24 h par adresse et repart à zéro au premier code correct. Un essai est compté avant la comparaison du code, donc des essais concurrents ne dépassent pas le budget.

Une IP cliente (IPv6 comptée par /64) peut demander au plus `OTP_REQUESTS_PER_IP_PER_HOUR` codes (20 par défaut) par fenêtre fixe d'une heure, toutes adresses confondues. Au-delà, la réponse est `429 OTP_RATE_LIMITED` avec `Retry-After`, et rien n'est envoyé ni écrit en cache. Ce décompte passe avant la lecture du compte, donc la réponse est la même pour toute adresse. Pour l'adresse de l'admin, le code est généré et gardé comme pour une autre adresse, avec les mêmes délais et le même compteur d'essais, mais il n'est jamais envoyé, et `/auth/otp/verify` répond toujours `401 OTP_INVALID` pour un admin.

**`POST /auth/otp/verify`**

```json
// Request
{ "email": "user@example.com", "code": "482910" }

// Response 200 — email connu
// Set-Cookie: refresh_token=...; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000
{
  "data": {
    "is_new_user": false,
    "access_token": "eyJ...",
    "registration_ticket": null
  }
}

// Response 200 — email inconnu : aucune ligne `users`, aucun cookie
{
  "data": {
    "is_new_user": true,
    "access_token": null,
    "registration_ticket": "a3f1c8e2-..."
  }
}

// Response 401 — code invalide ou expiré
{ "error": { "code": "OTP_INVALID", "message": "Code invalide ou expiré.", "status": 401 } }

// Response 401 — code valide, compte suspendu : ni token, ni cookie
{ "error": { "code": "ACCOUNT_SUSPENDED", "message": "Account is suspended.", "status": 401 } }
```

La suspension n'est vérifiée qu'une fois le code prouvé : sans accès à la boîte mail, on ne peut pas savoir qu'un compte est suspendu. `POST /auth/otp/request` répond donc comme pour tout autre compte.

**`POST /auth/refresh`**

```json
// Response 401 — compte suspendu ; Set-Cookie efface refresh_token
{ "error": { "code": "ACCOUNT_SUSPENDED", "message": "Account is suspended.", "status": 401 } }
```

Ce refus passe avant les contrôles de révocation et d'expiration : tous les tokens du compte reçoivent la même réponse, la fenêtre de grâce de la rotation n'émet rien, et aucune famille n'est révoquée. Toute route authentifiée renvoie aussi `401 ACCOUNT_SUSPENDED` pour un compte suspendu (extracteur `AuthUser`).

**`POST /auth/register`**

L'email n'est jamais lu dans le body : il provient du ticket, donc de l'OTP
vérifié. Obligations par rôle sur les champs de profil :

| Rôle | `last_name` | `phone` | `first_name` |
| ---- | ----------- | ------- | ------------ |
| `seeker`, `owner` | obligatoire | obligatoire | facultatif |
| `admin` | nullable | nullable | facultatif |

Invariant garanti en base par la contrainte `users_profile_complete_for_non_admin`
(migration `20260830120000`), borne `MAX_NAME_LENGTH = 100`
et format du téléphone camerounais (cf. §4).

```json
// Request
{
  "registration_ticket": "a3f1c8e2-...",
  "first_name": "Moussa",
  "last_name": "Diallo",
  "phone": "+237 6 77 12 34 56"
}

// Response 200
// Set-Cookie: refresh_token=...; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000
{ "data": { "access_token": "eyJ..." } }

// Response 401 — ticket inconnu, expiré ou déjà consommé
{ "error": { "code": "OTP_INVALID", "message": "Code invalide ou expiré.", "status": 401 } }

// Response 409 — l'email du ticket a été pris entre-temps
{ "error": { "code": "EMAIL_ALREADY_EXISTS", "message": "Ce compte existe déjà.", "status": 409 } }
```

---

### 4.2 Users

| Méthode   | Endpoint                    | Auth | Rôle      | Description                       |
| ---------- | --------------------------- | ---- | ---------- | ---------------------------------- |
| `GET`    | `/users/me`               | JWT  | tous       | Profil de l'utilisateur connecté |
| `PUT`    | `/users/me`               | JWT  | tous       | Mise à jour du profil            |
| `DELETE` | `/users/me`               | JWT  | tous sauf `admin` | Suppression du compte — cascade DB + nettoyage storage (listings, médias, avatar). Efface le cookie de refresh. Compte admin : `403 ADMIN_ACCOUNT_PROTECTED` |
| `POST`   | `/users/me/avatar`        | JWT  | tous       | Upload / remplacement de l'avatar — l'ancien fichier est supprimé du storage |
| `GET`    | `/users/me/owner-request` | JWT  | tous¹      | Statut de la demande en cours     |

¹ **Élargissement de rôle (MH-46-BE), définitif :** l'endpoint n'impose aucun filtre de rôle —
tout utilisateur authentifié peut lire sa propre demande, y compris `owner`/`admin` (utile après
approbation/rejet, ou pour un admin qui aurait aussi déposé une demande). Le contrat d'origine
ne visait que `seeker` ; cet élargissement le remplace.

**`GET /users/me` — Response 200**

```json
{
  "data": {
    "id": "uuid",
    "email": "user@example.com",
    "role": "seeker",
    "first_name": "Moussa",
    "last_name": "Diallo",
    "phone": null,
    "avatar_url": null,
    "is_active": true,
    "created_at": "2025-06-01T10:00:00Z"
  }
}
```

**`PUT /users/me`** — édition d'un profil déjà complet, jamais une complétion :
`last_name` et `phone` sont requis (mêmes règles que `/auth/register`),
`first_name` facultatif. Un `phone` omis est un 400, pas un effacement.

```json
// Request
{ "first_name": "Moussa", "last_name": "Diallo", "phone": "+237 6 77 12 34 56" }

// Response 404 — le compte n'existe plus
{ "error": { "code": "USER_NOT_FOUND", "message": "User not found.", "status": 404 } }
```

**`POST /users/me/avatar`**

```
Content-Type: multipart/form-data
Body: { file: <binary> }
```

Mêmes contraintes de validation que les photos de listing (magic bytes, formats JPEG/PNG/WebP, taille max 5 MB), puis ré-encodage (cf. §3.1). Stocké sous `avatars/{user_id}/{uuid}.{ext}`, l'extension suivant le format ré-encodé (`jpg` ou `png`). L'ancien avatar est supprimé du storage après écriture réussie du nouveau.

```json
// Response 200
{ "data": { "avatar_url": "https://..." } }
```

**`GET /users/me/owner-request` — Response 200**

`admin_note` n'est renseigné que si `status` vaut `rejected`. `reviewed_at` et `admin_note`
sont `null` tant que la demande n'a pas été traitée par un admin.

```json
// Une demande existe
{
  "data": {
    "id": "uuid",
    "status": "pending",
    "created_at": "2026-09-01T10:00:00Z",
    "reviewed_at": null,
    "admin_note": null
  }
}

// Aucune demande déposée — pas de 404
{ "data": null }
```

---

### 4.2bis Owner Requests

| Méthode | Endpoint           | Auth | Rôle      | Description                                          |
| -------- | ------------------ | ---- | ---------- | ----------------------------------------------------- |
| `POST` | `/owner-requests` | JWT  | `seeker` ou `owner` | Soumet la demande complète en un seul appel (atomique). `403` pour un admin |

**`POST /owner-requests`**

```
Content-Type: multipart/form-data
Body: {
  phone: string,
  secondary_phone?: string,        // ajouté par MH-45-BE — écrit sur owner_requests uniquement, jamais sur users.phone
  identity_data: <JSON string — { full_name, id_type, id_number }>,
  documents: <file[]>
}
```

Soumission atomique : si l'upload d'un document échoue, toute la requête échoue — aucun état intermédiaire n'est persisté (pas de `draft`). Les documents sont stockés sous `owner-requests/{request_id}/{uuid}.{ext}`, jamais exposés en statique — accès admin uniquement via `GET /admin/owner-requests/:id/documents/:doc_id` (cf. ARCHITECTURE.md §7.3).

Une image recto ou verso de plus de 8000 px de côté reçoit `422 INVALID_DOCUMENT`. Le nom d'origine d'un document est réduit à son nom de base, sans caractère de contrôle, à 255 caractères au plus, et devient `document` s'il ne reste rien.

```json
// Response 201
{ "data": { "id": "uuid", "status": "pending", "created_at": "..." } }

// Response 409 — demande déjà en cours
{ "error": { "code": "OWNER_REQUEST_ALREADY_PENDING", "status": 409 } }

// Response 422 — document invalide (format/taille)
{ "error": { "code": "INVALID_DOCUMENT", "status": 422 } }
```

---

### 4.3 Listings

| Méthode   | Endpoint                 | Auth | Rôle     | Description                                  |
| ---------- | ------------------------ | ---- | --------- | -------------------------------------------- |
| `GET`    | `/listings`            | Non  | —        | Feed public paginé (cover photo + résumé) |
| `GET`    | `/listings/:id`        | Optionnelle | —        | Détail complet + owner info (sans phone)    |
| `POST`   | `/listings`            | JWT  | `owner` | Créer un bien (brouillon)                   |
| `PUT`    | `/listings/:id`        | JWT  | `owner` | Modifier son bien                            |
| `DELETE` | `/listings/:id`        | JWT  | `owner` | Supprimer son bien et ses photos             |
| `GET`    | `/users/me/listings`   | JWT  | `owner` | Ses propres biens, brouillons compris        |
| `PATCH`  | `/listings/:id/status` | JWT  | `owner` | Changer le statut                            |
| `POST`   | `/listings/:id/publish` | JWT | `owner` | Publier un brouillon                         |
| `PATCH`  | `/listings/:id/cover`  | JWT  | `owner` | Définir la photo de couverture              |
| `PUT`    | `/listings/:id/media/order` | JWT | `owner` | Réordonner les photos                  |

`PATCH /listings/:id/cover` et `PUT /listings/:id/media/order` sont servis par le module `media`, seul à écrire dans `listing_media`. `GET /users/me/listings` est servi par `listings`.

**Règle de visibilité publique** : un bien est visible publiquement si et seulement si `published_at IS NOT NULL`, il a au moins une photo (une ligne de couverture), et son owner est actif (`is_active`) et a le rôle `owner` en base. Elle s'applique au feed, à son total, au filtre `owner_id`, à la recherche (§4.4), au détail et à la révélation du contact (§4.6). Masquer un bien ne modifie aucune ligne : il revient inchangé après une réactivation ou une nouvelle approbation.

Sur `GET /listings/:id`, l'authentification est optionnelle : un owner actif au rôle `owner` voit son bien quel que soit son état. Tout autre appelant (anonyme, seeker, admin, autre owner) reçoit un `404 LISTING_NOT_FOUND` identique à celui d'un id inconnu si le bien n'est pas public. Sur cette route, un owner rétrogradé reçoit ce même `404` pour ses propres biens, même si son jeton porte encore le rôle `owner`. Un en-tête `Authorization` absent est traité comme anonyme ; un en-tête présent mais mal formé, invalide, expiré, ou un compte suspendu, renvoie `401` (jamais un repli sur l'anonyme).

**Prix** : `price` est en XAF, sans centimes. C'est un prix par nuit quand `amenities` contient `furnished`, un loyer mensuel sinon ; le frontend choisit l'unité affichée selon cette règle. En entrée (`POST`, `PUT`, `price_min`, `price_max`), c'est un entier. En sortie, c'est un nombre JSON à virgule (`150000.0`), lu depuis `price::float8`. La devise n'apparaît pas dans l'API : la colonne `currency` vaut toujours `XAF` au MVP (§2.2).

**Statut et publication** : `status` (`available` / `unavailable`) et `published_at` sont indépendants. Le feed montre les biens publics des deux statuts ; le filtre `status` restreint à l'un des deux. Changer le statut ne publie ni ne dépublie rien.

**`GET /listings` — Query params**

| Paramètre   | Type        | Description                                 |
| ------------ | ----------- | ------------------------------------------- |
| `owner_id` | `uuid`    | Filtrer par propriétaire                   |
| `city`     | `string`  | Filtre par ville                            |
| `neighborhood` | `string` | Filtre par quartier                    |
| `type`     | `enum`, répétable | `apartment\|studio\|house\|room\|villa\|other`. `type=apartment&type=studio` garde les biens de l'un ou l'autre type ; absent : tous |
| `status`   | `enum`    | `available\|unavailable` ; absent : les deux |
| `page`     | `integer` | Défaut : 1                                 |
| `per_page` | `integer` | Défaut : 20, max : 50                      |

`city` et `neighborhood` sont normalisés comme à l'enregistrement (trim, espaces internes réduits à un seul), puis comparés à la valeur entière, sans tenir compte de la casse ni des accents : « yaounde » trouve « Yaoundé », « Bonap » ne trouve pas « Bonapriso ». Une valeur vide après normalisation est ignorée. Un caractère NUL, une valeur `type` (y compris l'une des valeurs répétées) ou `status` inconnue, ou un paramètre mal formé renvoient `400 INVALID_QUERY_PARAM`.

Le feed est trié du plus récent au plus ancien (`created_at` décroissant, puis `id` décroissant).

**`GET /listings` — Response 200**

```json
{
  "data": [
    {
      "id": "uuid",
      "title": "Studio meublé Bonapriso",
      "type": "studio",
      "status": "available",
      "city": "Douala",
      "neighborhood": "Bonapriso",
      "price": 150000.0,
      "surface_m2": 35,
      "bedrooms": 1,
      "amenities": ["furnished"],
      "cover_photo_url": "https://...",
      "cover_card_url": "https://...",
      "published_at": "2025-06-02T09:00:00Z",
      "owner": { "id": "uuid", "first_name": "Moussa", "last_name": "Diallo" }
    }
  ],
  "pagination": { "page": 1, "per_page": 20, "total": 47, "total_pages": 3 }
}
```

`published_at` n'est jamais `null` dans le feed (règle de visibilité publique).

**`GET /users/me/listings` — Query params** : `page` et `per_page`, avec les mêmes défauts et bornes que le feed. Le propriétaire est toujours l'appelant ; aucun paramètre ne permet de le changer.

**`GET /users/me/listings` — Response 200**

Tous les biens de l'appelant, sans règle de visibilité publique : brouillons et biens sans photo compris, quel que soit le statut, triés par `created_at` décroissant. Même forme qu'un élément du feed ; `published_at` vaut `null` pour un brouillon et `cover_photo_url` vaut `null` pour un bien sans photo. `403` pour un seeker ou un admin, `401` sans jeton.

```json
{
  "data": [
    {
      "id": "uuid",
      "title": "Studio meublé Bonapriso",
      "type": "studio",
      "status": "available",
      "city": "Douala",
      "neighborhood": "Bonapriso",
      "price": 150000.0,
      "surface_m2": 35,
      "bedrooms": 1,
      "amenities": ["furnished"],
      "cover_photo_url": null,
      "published_at": null,
      "owner": { "id": "uuid", "first_name": "Moussa", "last_name": "Diallo" }
    }
  ],
  "pagination": { "page": 1, "per_page": 20, "total": 1, "total_pages": 1 }
}
```

**`GET /listings/:id` — Response 200**

```json
{
  "data": {
    "id": "uuid",
    "title": "Studio meublé Bonapriso",
    "description": "...",
    "type": "studio",
    "status": "available",
    "city": "Douala",
    "neighborhood": "Bonapriso",
    "price": 150000.0,
    "surface_m2": 35,
    "rooms": null,
    "bedrooms": 1,
    "living_rooms": 1,
    "showers": 1,
    "kitchens": 1,
    "amenities": ["furnished", "fence"],
    "media": [
      { "id": "uuid", "url": "https://...", "card_url": "https://...", "is_cover": true, "position": 0 },
      { "id": "uuid", "url": "https://...", "card_url": null, "is_cover": false, "position": 1 }
    ],
    "owner": {
      "id": "uuid",
      "first_name": "Moussa",
      "last_name": "Diallo",
      "avatar_url": null
    },
    "created_at": "2025-06-01T10:00:00Z",
    "published_at": null
  }
}
```

**`POST /listings`**

Crée un brouillon de l'appelant : `status` vaut `available`, `published_at` vaut `null`. Le bien reste invisible du public jusqu'à `POST /listings/:id/publish`. Response `201` : même forme que `GET /listings/:id`.

```json
// Request
{
  "title": "Studio meublé Bonapriso",
  "description": "...",
  "type": "studio",
  "price": 150000,
  "city": "Douala",
  "neighborhood": "Bonapriso",
  "surface_m2": 35,
  "bedrooms": 1,
  "living_rooms": 1,
  "showers": 1,
  "kitchens": 1,
  "amenities": ["furnished", "fence"]
}
```

**Règles de validation** (communes à `POST` et `PUT`) :

| Champ | Requis | Règle |
| ----- | ------ | ----- |
| `title` | oui | 5 à 120 caractères après trim |
| `description` | oui | 20 à 2 000 caractères après trim |
| `type` | oui | `apartment`, `studio`, `house`, `room`, `villa` ou `other` |
| `price` | oui | Entier, 1 à 9 999 999 999 (XAF, par nuit si meublé, sinon par mois) |
| `city` | oui | 100 caractères max ; trim, espaces internes réduits à un seul ; vide refusé |
| `neighborhood` | oui | Mêmes règles que `city` |
| `surface_m2` | non | Entier, 1 à 100 000 |
| `rooms` | non | Entier, 0 à 100 |
| `bedrooms`, `living_rooms`, `showers`, `kitchens` | non | Entier, 0 à 50 |
| `amenities` | non | Liste de `furnished`, `modern`, `kitchenette`, `fence`, `parking` ; doublons retirés, valeur inconnue refusée |

L'API accepte ces champs pour tous les types. Le formulaire, lui, propose `furnished`, `modern`, `kitchenette` et `fence` pour une chambre, et les quatre nombres avec `furnished`, `fence` et `parking` pour les autres types.

Un caractère NUL dans un champ texte est refusé. Toutes les violations sont collectées avant de répondre : un seul `422 VALIDATION_FAILED` liste chaque champ fautif dans `error.fields`. Un champ requis absent est un `422`, pas un `400`. Un JSON mal formé, ou une valeur du mauvais type JSON (un `price` décimal ou en chaîne, par exemple), donne `400`. `owner_id`, `status`, `published_at` et `created_at` présents dans le corps sont ignorés.

```json
// Response 422
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "...",
    "status": 422,
    "fields": [
      { "field": "title", "message": "title must be between 5 and 120 characters." },
      { "field": "price", "message": "price must be between 1 and 9999999999." }
    ]
  }
}
```

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `201` | Brouillon créé                                                                        |
| `400` | Corps JSON mal formé                                                                 |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `422` | `VALIDATION_FAILED`, une entrée par champ invalide dans `error.fields`               |

**`PUT /listings/:id`**

Remplacement complet des champs éditables : même corps, même validation et même normalisation que `POST /listings`. Un champ numérique facultatif absent est remis à `null`, et `amenities` absent est remis à une liste vide. `status`, `published_at`, `owner_id` et `created_at` ne sont jamais modifiés ; présents dans le corps, ils sont ignorés. Le contrôle de propriété et l'écriture se font dans un seul `UPDATE … WHERE id = $1 AND owner_id = $2`.

```json
// Request
{
  "title": "Studio meublé Bonapriso",
  "description": "...",
  "type": "studio",
  "price": 150000,
  "city": "Douala",
  "neighborhood": "Bonapriso",
  "surface_m2": 35,
  "bedrooms": 1,
  "living_rooms": 1,
  "showers": 1,
  "kitchens": 1,
  "amenities": ["furnished", "fence"]
}
```

Response 200 : même forme que `GET /listings/:id`, brouillon compris (lecture côté propriétaire).

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `200` | Bien mis à jour                                                                       |
| `400` | Corps JSON mal formé                                                                 |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `404` | `LISTING_NOT_FOUND` : id inconnu ou bien d'un autre owner (même réponse, jamais `403`) |
| `422` | `VALIDATION_FAILED`, une entrée par champ invalide dans `error.fields`               |

**`POST /listings/:id/publish`**

Pas de corps. Sur un brouillon qui a au moins une photo, pose `published_at` et répond `200` avec la même forme que `GET /listings/:id`. Un bien déjà publié répond aussi `200` et garde son `published_at` d'origine. Aucun autre champ n'est modifié. La publication est irréversible au MVP.

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `200` | Bien publié, ou déjà publié                                                           |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `404` | `LISTING_NOT_FOUND` : id inconnu ou bien d'un autre owner (même réponse, jamais `403`) |
| `409` | `PHOTO_REQUIRED` : brouillon sans photo, qui reste un brouillon                       |

**`PATCH /listings/:id/status`**

Fonctionne aussi sur un brouillon. `published_at` n'est jamais modifié. Redemander le statut courant répond aussi `200`.

```json
// Request
{ "status": "unavailable" }

// Response 200
{ "data": { "id": "uuid", "status": "unavailable" } }
```

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `200` | Statut posé                                                                           |
| `400` | Corps JSON mal formé                                                                 |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `404` | `LISTING_NOT_FOUND` : id inconnu ou bien d'un autre owner (même réponse, jamais `403`) |
| `422` | `VALIDATION_FAILED` sur `status` : absent, ou autre que `available` / `unavailable`  |

**`DELETE /listings/:id`**

Supprime définitivement le bien et ses photos. Response `204`, sans corps. La ligne est verrouillée comme pour un upload, puis supprimée (cascade sur `listing_media`) et commitée ; les fichiers sont supprimés ensuite en best-effort. Une panne du storage ne peut laisser qu'un fichier orphelin (cf. ARCHITECTURE.md §8.1).

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `204` | Bien et photos supprimés                                                              |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `404` | `LISTING_NOT_FOUND` : id inconnu, déjà supprimé, ou bien d'un autre owner             |

**`PATCH /listings/:id/cover`**

```json
// Request
{ "media_id": "uuid" }

// Response 200 — la nouvelle cover
{ "data": { "id": "uuid", "url": "https://...", "is_cover": true, "position": 1 } }
```

L'ancienne cover est rétrogradée et la nouvelle promue dans une seule transaction, sous le verrou du listing. Désigner la cover actuelle répond aussi `200`, sans écriture.

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `200` | Cover changée                                                                         |
| `400` | `BAD_REQUEST` : corps illisible (JSON mal formé, `Content-Type` absent, `media_id` absent ou UUID invalide) |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `404` | `LISTING_NOT_FOUND` (bien inconnu ou d'un autre owner) ou `MEDIA_NOT_FOUND` (photo absente de ce bien) |

**`PUT /listings/:id/media/order`**

`media_ids` donne l'ordre voulu et doit contenir exactement les photos actuelles du bien. Les positions sont réécrites de 0 à n−1 dans l'ordre envoyé, dans une seule transaction : une erreur ne change aucune position. La réponse liste les photos dans l'ordre d'affichage (§4.5), la cover d'abord.

```json
// Request
{ "media_ids": ["uuid-2", "uuid-1", "uuid-3"] }

// Response 200
{
  "data": [
    { "id": "uuid-1", "url": "https://...", "is_cover": true,  "position": 1 },
    { "id": "uuid-2", "url": "https://...", "is_cover": false, "position": 0 },
    { "id": "uuid-3", "url": "https://...", "is_cover": false, "position": 2 }
  ]
}
```

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `200` | Ordre enregistré                                                                      |
| `400` | Corps JSON mal formé, y compris un UUID invalide                                      |
| `401` | Jeton absent ou invalide                                                              |
| `403` | Appelant seeker ou admin                                                              |
| `404` | `LISTING_NOT_FOUND` : id inconnu ou bien d'un autre owner                              |
| `409` | `MEDIA_ORDER_CONFLICT` : les ids ne correspondent pas aux photos actuelles du bien     |
| `422` | `VALIDATION_FAILED` sur `media_ids` : absent, vide, ou avec un doublon               |

---

### 4.4 Search

| Méthode | Endpoint    | Auth | Description                   |
| -------- | ----------- | ---- | ----------------------------- |
| `GET`  | `/search` | Non  | Mots-clés + filtres combinés |

Servi par le module `listings` (tag OpenAPI `listings`), pas par un module dédié (cf. ARCHITECTURE.md ADR-12). Le feed et la recherche passent par les deux mêmes requêtes SQL (comptage et page) : ils partagent la règle de visibilité publique (§4.3 : publié, au moins une photo, owner actif au rôle `owner`), les filtres et la pagination, et `total` reste aligné sur les pages. Réponse : même enveloppe et mêmes éléments que `GET /listings`.

**Query params**

| Paramètre    | Type        | Description                                       |
| ------------- | ----------- | ------------------------------------------------- |
| `q`         | `string`  | Mots-clés, 100 caractères max après trim. Vide ou absent : pas de recherche par mots-clés |
| `owner_id`  | `uuid`    | Filtrer par propriétaire                         |
| `city`      | `string`  | Filtre par ville, mêmes règles que le feed (§4.3) |
| `neighborhood` | `string` | Filtre par quartier, mêmes règles que le feed |
| `type`      | `enum`, répétable | Comme le feed : un bien de l'un des types donnés |
| `status`    | `enum`    | `available\|unavailable` ; absent : les deux     |
| `rate`      | `enum`    | `monthly\|nightly` ; `nightly` garde les biens meublés, `monthly` les autres ; absent : les deux |
| `price_min` | `integer` | Prix minimum en XAF, inclus, 0 ou plus ; à combiner avec `rate` |
| `price_max` | `integer` | Prix maximum en XAF, inclus, 0 ou plus, pas sous `price_min` ; à combiner avec `rate` |
| `page`      | `integer` | Défaut : 1                                       |
| `per_page`  | `integer` | Défaut : 20, max : 50                            |

Chaque borne de prix peut venir seule. Tous les filtres se combinent (ET).

**Correspondance des mots-clés** : `q` passe par `websearch_to_tsquery('french', unaccent(q))` et se compare à `search_vector` (§2.2) : titre, ville, quartier, nom de l'owner, libellé du type en français et en anglais, description. La casse et les accents sont ignorés, et la racinisation française s'applique (« appartements » trouve « appartement »). Seuls les mots entiers correspondent : pas de préfixe ni de recherche floue. La syntaxe web est acceptée : `"phrase exacte"`, `OR`, `-exclu`. Une syntaxe mal formée (guillemet non fermé, `OR` isolé) ne lève jamais d'erreur. Une requête faite uniquement de mots vides (« le de ») ne trouve rien : `200` avec une liste vide et `total: 0`.

**Tri** : avec `q`, par palier de pertinence, puis du plus récent au plus ancien (`created_at` décroissant, puis `id` décroissant).

| Palier | Le mot-clé correspond dans |
| ------ | -------------------------- |
| 1 | Le titre (poids A) |
| 2 | La ville, le quartier, le nom de l'owner ou le libellé du type (poids B) |
| 3 | La description seulement (poids C) |

Sans `q`, l'ordre est celui du feed.

**Erreurs** : `400 INVALID_QUERY_PARAM` pour un `q` de plus de 100 caractères, un `type` ou un `status` inconnu, un `owner_id` mal formé, une borne de prix non entière, négative ou inversée (`price_min > price_max`), ou un caractère NUL dans `q` ou un filtre de lieu.

**Performance** : `search_vector` porte l'index GIN `idx_listings_search`. Le filtre de prix n'a pas d'index (ARCHITECTURE.md R-07).

---

### 4.5 Media

| Méthode   | Endpoint          | Auth | Rôle     | Description        |
| ---------- | ----------------- | ---- | --------- | ------------------ |
| `POST`   | `/media/upload` | JWT  | `owner` | Upload une photo   |
| `DELETE` | `/media/:id`    | JWT  | `owner` | Supprime un média |

**`POST /media/upload`**

```
Content-Type: multipart/form-data
Body: { listing_id: uuid, file: <binary> }
```

Contraintes : formats JPEG / PNG / WebP validés par **magic bytes** (crate `infer`, pas par extension ni `Content-Type` déclaré), taille max 5 MB, max 5 photos par listing. Le nom de fichier stocké est toujours généré côté serveur (UUID) — jamais dérivé du nom fourni par le client. La photo est ré-encodée avant stockage (cf. §3.1) : l'extension de l'URL renvoyée suit le format ré-encodé (`jpg` ou `png`), et une image de plus de 8000 px de côté reçoit `422 INVALID_FILE`. `url` pointe la photo (2048 px max) et `card_url` sa version carte (800 px max), à charger dans les cartes du feed (`cover_card_url`). `card_url` vaut `null` sur une photo antérieure à cette version : le client affiche alors `url`. Supprimer une photo, un bien ou un compte supprime les deux fichiers ; un upload qui échoue n'en laisse aucun.

**Sélection automatique de la cover :** la première photo uploadée sur un listing (`listing_media` vide pour ce `listing_id`) est automatiquement marquée `is_cover = true`. Les uploads suivants sont `is_cover = false` par défaut. L'owner peut ensuite désigner une autre photo existante comme cover via `PATCH /listings/:id/cover` (§4.3) — aucune action manuelle n'est requise pour qu'un listing ait une cover dès sa première photo.
La cover ne peut pas être supprimée sans en avoir désigné une autre au préalable.

**Ordre d'affichage :** la cover d'abord, puis `position` croissante, puis la date d'upload, puis `id`. `PUT /listings/:id/media/order` réécrit les positions de 0 à n−1 dans l'ordre envoyé ; un upload prend la position qui suit la plus haute existante.

```json
// Response 201 — première photo du listing (cover automatique)
{ "data": { "id": "uuid", "url": "https://...", "card_url": "https://...", "is_cover": true, "position": 0 } }

// Response 201 — photo suivante
{ "data": { "id": "uuid", "url": "https://...", "card_url": "https://...", "is_cover": false, "position": 2 } }
```

---

### 4.6 Contact

| Méthode | Endpoint                  | Auth | Rôle                 | Description                        |
| -------- | ------------------------- | ---- | --------------------- | ---------------------------------- |
| `GET`  | `/listings/:id/contact` | JWT  | `seeker` ou `owner` | Révèle les numéros de l'owner |
| `POST` | `/contact/messages`     | —    | public               | Envoie un message de la page Contact à `ADMIN_NOTIFICATION_EMAIL` |

`POST /contact/messages` reçoit `{ name, email, message }` (message de 10 à 2000 caractères) et répond `200`. Un message par adresse et par fenêtre `OTP_RATE_LIMIT_SECONDS`, et `CONTACT_MESSAGES_PER_IP_PER_HOUR` messages (3 par défaut) par heure par IP cliente toutes adresses confondues, sinon `429 RATE_LIMITED`; l'envoi SMTP est best-effort (template `contact_message.html`). `GET /admin/owner-requests?q=` cherche dans le nom et l'e-mail du demandeur, sans tenir compte de la casse ni des accents.

Servi par le module `contact` (tag OpenAPI `contact`). `phone` est le téléphone du profil de l'owner. `secondary_phone` est le numéro secondaire saisi dans sa demande owner : celle approuvée le plus récemment, `null` s'il n'en a pas donné. Les deux numéros sont renvoyés tels que stockés.

```json
// Response 200
{ "data": { "phone": "+237677123456", "secondary_phone": "+237699001122" } }

// Response 429 — plafond de révélations atteint (en-tête Retry-After: 5400)
{ "error": { "code": "CONTACT_RATE_LIMITED", "message": "Too many contact reveals. Please wait before trying again.", "status": 429 } }
```

**Conditions de révélation** : le bien est visible publiquement (règle du §4.3, donc son owner est actif et a le rôle `owner`), qu'il soit `available` ou `unavailable`, et son owner a un téléphone de profil. Si une condition manque, la réponse est un `404 LISTING_NOT_FOUND` identique à celui d'un id inconnu. Un owner qui appelle la route sur son propre bien reçoit ses numéros aux mêmes conditions.

**Plafond par utilisateur** : au plus `CONTACT_REVEAL_MAX_PER_WINDOW` biens distincts par `CONTACT_REVEAL_WINDOW_SECONDS` (30 par 8 h par défaut, cf. §8), en fenêtre fixe ouverte par la première révélation comptée. Révéler à nouveau un bien déjà révélé dans la fenêtre réussit, ne compte pas, et reste possible une fois le plafond atteint. Le plafond s'applique après la lecture en base : un `404` ne compte pas, n'ouvre pas de fenêtre, et reste un `404` même plafond atteint. À la fin de la fenêtre, l'utilisateur peut révéler de nouveau le maximum de biens distincts. Le compte est par `user_id`, pas par IP : deux utilisateurs derrière la même IP ont chacun le leur. Chaque refus écrit une ligne de log `warn` avec le `user_id`. Le compte vit en mémoire (moka) : un redémarrage le remet à zéro (cf. ARCHITECTURE.md R-12). La limite générique par IP (`RATE_LIMIT_*`, `429 RATE_LIMITED`) s'applique aussi à cette route.

| Code    | Cas                                                                                  |
| ------- | ------------------------------------------------------------------------------------ |
| `200` | Numéros révélés ; compte dans le plafond si le bien est nouveau dans la fenêtre       |
| `401` | Jeton absent, mal formé, invalide ou expiré, ou compte suspendu                       |
| `403` | Appelant admin                                                                        |
| `404` | `LISTING_NOT_FOUND` : bien inconnu, non visible publiquement (owner suspendu ou rétrogradé compris), ou owner sans téléphone |
| `429` | `CONTACT_RATE_LIMITED` : plafond atteint et bien pas encore révélé dans la fenêtre. L'en-tête `Retry-After` donne les secondes restantes dans la fenêtre |

`401`, `403`, `404` et `429` ne comptent pas dans le plafond.

---

### 4.7 Admin

Toutes ces routes exigent un JWT de rôle `admin` : `401` sans jeton valable ou pour un compte suspendu, `403 FORBIDDEN` pour un seeker ou un owner. Tag OpenAPI `admin`. Chaque groupe de routes vit dans le module qui possède ses données (cf. ARCHITECTURE.md ADR-13).

| Méthode   | Endpoint                                      | Module           | Description                                       |
| ---------- | --------------------------------------------- | ---------------- | ------------------------------------------------- |
| `GET`    | `/admin/listings`                           | `listings`       | Liste tous les biens, quel que soit leur état     |
| `DELETE` | `/admin/listings/:id`                       | `listings`       | Supprime un bien et ses photos                    |
| `GET`    | `/admin/users`                              | `users`          | Liste tous les comptes                            |
| `PATCH`  | `/admin/users/:id`                          | `users`          | Suspend ou réactive un compte                     |
| `DELETE` | `/admin/users/:id`                          | `users`          | Supprime un compte, ses données et ses fichiers   |
| `POST`   | `/admin/users/:id/revoke-owner`             | `users`          | Retire le rôle owner                              |
| `GET`    | `/admin/owner-requests`                     | `admin`          | File des demandes owner (filtres `status`, `q`)   |
| `GET`    | `/admin/owner-requests/:id`                 | `admin`          | Détail d'une demande, identité et documents       |
| `GET`    | `/admin/owner-requests/:id/documents/:doc_id` | `admin`        | Lecture contrôlée d'un document d'identité        |
| `PATCH`  | `/admin/owner-requests/:id`                 | `admin`          | Approuve ou rejette une demande                   |

Les listes utilisent l'enveloppe paginée commune (`page` : défaut 1 ; `per_page` : défaut 20, ramené à 50 au plus).

**`GET /admin/listings`**

Tous les biens, brouillons et biens sans photo compris, du plus récent au plus ancien (`created_at` décroissant, puis `id` décroissant). Les filtres se combinent (ET).

| Paramètre    | Type     | Description                                                   |
| ------------ | -------- | ------------------------------------------------------------- |
| `status`     | `enum`   | `available\|unavailable` ; absent : les deux                  |
| `visibility` | `enum`   | Voir le tableau ci-dessous ; absent : toutes                  |
| `owner_id`   | `uuid`   | Biens d'un owner ; un owner inconnu donne une page vide       |
| `page`       | `integer` | Défaut : 1                                                   |
| `per_page`   | `integer` | Défaut : 20, max : 50                                        |

| `visibility` | Signification                                                                             |
| ------------ | ----------------------------------------------------------------------------------------- |
| `draft`      | Brouillon : `published_at` nul                                                            |
| `no_photo`   | Publié, sans photo                                                                        |
| `public`     | Visible publiquement (règle du §4.3)                                                      |
| `hidden`     | Publié avec une photo, mais masqué : son owner est suspendu ou n'a plus le rôle `owner`   |

```json
// Response 200
{
  "data": [
    {
      "id": "uuid",
      "title": "Appartement à Bastos",
      "type": "apartment",
      "city": "Yaoundé",
      "neighborhood": "Bastos",
      "price": 150000.0,
      "status": "available",
      "visibility": "hidden",
      "published_at": "2026-11-01T08:00:00Z",
      "created_at": "2026-10-30T08:00:00Z",
      "owner": { "id": "uuid", "first_name": "Moussa", "last_name": "Diallo", "email": "owner@example.com" }
    }
  ],
  "pagination": { "page": 1, "per_page": 20, "total": 1, "total_pages": 1 }
}
```

`published_at` vaut `null` pour un brouillon. Un élément ne porte ni description, ni photo, ni téléphone. Le paramètre `q` (100 caractères max) filtre sur le titre, la ville, le nom ou l'e-mail du propriétaire, sans tenir compte de la casse ni des accents. `400 INVALID_QUERY_PARAM` pour un `status` ou une `visibility` inconnus, un `owner_id` mal formé, un `q` trop long, ou un `page` ou `per_page` non entier.

Le statut de disponibilité n'est modifiable que par le propriétaire du bien (`PATCH /listings/:id/status`) : l'admin le consulte, il ne le change pas (`PATCH /admin/listings/:id` n'existe pas).

**`DELETE /admin/listings/:id`**

Supprime définitivement le bien et ses photos. Response `204`, sans corps. Même séquence que `DELETE /listings/:id` (§4.3) : la ligne est verrouillée, le `DELETE` SQL est commité, puis les fichiers sont supprimés en best-effort. `404 LISTING_NOT_FOUND` pour un id inconnu ou un bien déjà supprimé.

**`GET /admin/users`**

Tous les comptes, le compte admin compris, du plus récent au plus ancien (`created_at` décroissant, puis `id` décroissant). Les filtres se combinent (ET).

| Paramètre  | Type      | Description                                                                                      |
| ---------- | --------- | ------------------------------------------------------------------------------------------------ |
| `role`     | `enum`    | `seeker\|owner\|admin` ; absent : tous                                                           |
| `state`    | `enum`    | `active\|suspended` (`suspended` : `is_active = false`) ; absent : tous                          |
| `q`        | `string`  | Sous-chaîne de l'email, du prénom ou du nom, sans tenir compte de la casse ni des accents. 100 caractères max après trim ; vide : pas de recherche |
| `page`     | `integer` | Défaut : 1                                                                                       |
| `per_page` | `integer` | Défaut : 20, max : 50                                                                            |

```json
// Response 200
{
  "data": [
    {
      "id": "uuid",
      "email": "owner@example.com",
      "first_name": "Moussa",
      "last_name": "Diallo",
      "phone": "+237677123456",
      "role": "owner",
      "is_active": true,
      "created_at": "2026-09-01T10:00:00Z",
      "listing_count": 3
    }
  ],
  "pagination": { "page": 1, "per_page": 20, "total": 1, "total_pages": 1 }
}
```

`listing_count` compte tous les biens du compte, brouillons compris. Un élément ne porte jamais les données d'identité d'une demande owner. `400 INVALID_QUERY_PARAM` pour un `role` ou un `state` inconnu, un `q` trop long ou contenant un caractère NUL, ou un `page` ou `per_page` non entier.

**`PATCH /admin/users/:id`**

Suspend (`false`) ou réactive (`true`) un compte. Redemander l'état courant répond aussi `200` et ne change rien. Effets sur la connexion, les sessions et les biens : ARCHITECTURE.md §8.1.

```json
// Request
{ "is_active": false }

// Response 200 : même élément que GET /admin/users
{ "data": { "id": "uuid", "is_active": false, "...": "..." } }
```

| Code    | Cas                                                                                 |
| ------- | ----------------------------------------------------------------------------------- |
| `200` | État posé                                                                             |
| `400` | Corps JSON mal formé                                                                  |
| `403` | `FORBIDDEN` : appelant non admin. `ADMIN_ACCOUNT_PROTECTED` : la cible est un compte admin |
| `404` | `USER_NOT_FOUND` : id inconnu                                                         |
| `422` | `VALIDATION_FAILED` sur `is_active` : absent, ou non booléen                          |

**`DELETE /admin/users/:id`**

Supprime le compte, ses biens, ses demandes owner et leurs fichiers, avec le même nettoyage que `DELETE /users/me` (cf. ARCHITECTURE.md §8.1). La session ouverte du compte prend fin. Response `204`, sans corps.

| Code    | Cas                                                                                 |
| ------- | ----------------------------------------------------------------------------------- |
| `204` | Compte, données et fichiers supprimés                                                 |
| `403` | `FORBIDDEN` : appelant non admin. `ADMIN_ACCOUNT_PROTECTED` : la cible est un compte admin |
| `404` | `USER_NOT_FOUND` : id inconnu                                                         |

**`POST /admin/users/:id/revoke-owner`**

Pas de corps. Remet le compte au rôle `seeker`, qu'il soit actif ou suspendu. Ses biens sont conservés et sortent de la vue publique (`hidden`). Aucun email n'est envoyé. Le retrait s'applique dès la requête suivante, même avec un access token émis avant (`403 FORBIDDEN` sur les routes owner). Nouvelle demande : ARCHITECTURE.md §8.1.

```json
// Response 200 : même élément que GET /admin/users
{ "data": { "id": "uuid", "role": "seeker", "...": "..." } }

// Response 409
{ "error": { "code": "NOT_AN_OWNER", "message": "This user is not an owner.", "status": 409 } }
```

| Code    | Cas                                                                                 |
| ------- | ----------------------------------------------------------------------------------- |
| `200` | Rôle retiré                                                                           |
| `403` | `FORBIDDEN` : appelant non admin. `ADMIN_ACCOUNT_PROTECTED` : la cible est un compte admin |
| `404` | `USER_NOT_FOUND` : id inconnu                                                         |
| `409` | `NOT_AN_OWNER` : la cible n'a pas le rôle `owner`, y compris après une révocation concurrente |

**`GET /admin/owner-requests`**

File des demandes, de la plus récente à la plus ancienne. `status` : `pending\|approved\|rejected` ; absent : toutes. Une valeur inconnue donne `400 INVALID_QUERY_PARAM`. `page` et `per_page` comme ci-dessus. Un élément ne porte ni `identity_data` ni documents.

```json
// Response 200
{
  "data": [
    {
      "id": "uuid",
      "email": "user@example.com",
      "full_name": "Moussa Diallo",
      "phone": "+237677123456",
      "secondary_phone": null,
      "status": "pending",
      "created_at": "2026-09-01T10:00:00Z",
      "reviewed_at": null,
      "admin_note": null
    }
  ],
  "pagination": { "page": 1, "per_page": 20, "total": 1, "total_pages": 1 }
}
```

**`GET /admin/owner-requests/:id`**

Seule route qui renvoie `identity_data` et les descripteurs de documents, une demande à la fois. `storage_key` n'est jamais exposé. `side` est omis quand le document n'a pas de face. `404 OWNER_REQUEST_NOT_FOUND` pour un id inconnu.

```json
// Response 200 : mêmes champs que la file, plus identity_data et documents
{
  "data": {
    "id": "uuid",
    "status": "pending",
    "identity_data": { "full_name": "Moussa Diallo", "id_type": "national_id", "id_number": "123456789" },
    "documents": [
      { "doc_id": "uuid", "original_filename": "recto.jpg", "content_type": "image/jpeg", "side": "front" }
    ],
    "...": "..."
  }
}
```

**`GET /admin/owner-requests/:id/documents/:doc_id`**

Renvoie les octets du document : seule lecture du storage proxifiée par le backend (exception au principe no-proxy, cf. ARCHITECTURE.md §7.3). En-têtes : `Content-Type` déterminé à l'upload par les magic bytes, `Content-Disposition: inline` avec un nom construit par le serveur (`document-<doc_id>.<ext>`, extension tirée du type détecté), `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`. Chaque accès écrit une ligne de log. `404 OWNER_REQUEST_NOT_FOUND` pour une demande inconnue ; `404 OWNER_REQUEST_DOCUMENT_NOT_FOUND` pour un document inconnu dans cette demande, ou absent du storage.

**`PATCH /admin/owner-requests/:id`**

L'approbation passe aussi le compte de `seeker` à `owner`, dans la même transaction. L'email de décision part après le commit, en best-effort. Si le compte a des biens masqués par une révocation, l'approbation les rend de nouveau publics, inchangés.

```json
// Request
{ "status": "approved", "admin_note": "Dossier complet." }

// Response 200 : même forme que GET /admin/owner-requests/:id
```

| Code    | Cas                                                                                 |
| ------- | ----------------------------------------------------------------------------------- |
| `200` | Décision enregistrée                                                                  |
| `400` | JSON mal formé ; `status` autre que `approved` / `rejected` ; `BAD_REQUEST` si `admin_note` dépasse 1000 caractères après trim |
| `404` | `OWNER_REQUEST_NOT_FOUND` : id inconnu                                                |
| `409` | `OWNER_REQUEST_ALREADY_REVIEWED` : la demande n'est plus `pending`                    |

---

## 5. Génération des Types TypeScript

### Pipeline

```
1. Backend démarre → utoipa monte /api/docs/openapi.json
2. npm run generate:types → openapi-typescript consomme le JSON
3. src/shared/api/types.ts est régénéré
4. Les features importent les types depuis types.ts
```

### Configuration `package.json`

```json
{
  "scripts": {
    "generate:types": "openapi-typescript http://localhost:3000/api/docs/openapi.json -o src/shared/api/types.ts",
    "dev": "npm run generate:types && vite"
  }
}
```

**Règle :** `src/shared/api/types.ts` est ajouté au `.gitignore`. Il est régénéré à chaque démarrage en développement et dans la pipeline CI avant le build frontend.

---

## 6. Stratégie de Tests

### 6.1 Règle Générale

Le backend a deux niveaux de tests.

- Tests unitaires : dans un bloc `#[cfg(test)] mod tests` en fin de chaque fichier, sans fichier `tests.rs` séparé. Ils couvrent la logique qui ne touche pas la base : règles métier, validation, parsing, configuration. Le stockage y est remplacé par `infra/storage/test_support.rs`. Aucun repository n'est mocké : les repositories sont des fonctions libres sur `&PgPool`, sans trait. Une règle qui dépend de la base se teste donc au niveau intégration.
- Tests d'intégration : dans `backend/tests/integration/`, compilés seulement avec la feature `integration`. Chaque test a sa propre base, créée et migrée par `#[sqlx::test]`, et passe par `harness::TestApp` : le vrai router en mémoire, un répertoire de stockage temporaire et des caches de test. Un cas que l'API ne peut pas provoquer appelle directement le repository, comme le rollback de `create_account`. Une transaction englobante rollbackée ne conviendrait pas, car le code applicatif committe ses propres transactions.

Chaque ticket de flux de l'EP-14 a livré un fichier de test :

| Fichier                  | Ticket | Parcours couvert                                                     |
| ------------------------ | ------ | -------------------------------------------------------------------- |
| `auth_session.rs`      | MH-79  | OTP, inscription, refresh, déconnexion, suspension, connexion admin |
| `owner_onboarding.rs`  | MH-80  | Demande owner, revue admin, téléchargement des pièces              |
| `listing_lifecycle.rs` | MH-81  | Brouillon, photos, cover, ordre, publication, suppression          |
| `discovery.rs`         | MH-82  | Visibilité publique, feed, filtres, recherche                      |
| `contact_reveal.rs`    | MH-83  | Révélation du contact et son plafond                                |
| `contact_message.rs`   | MH-90  | Messages de la page Contact, plafonds par adresse et par IP         |
| `admin_moderation.rs`  | MH-84  | Modération admin, suppression de compte et nettoyage du stockage    |
| `user_profile.rs`      | MH-85  | Remplacement de l'avatar, refus de suppression d'un compte admin    |

`harness_checks.rs` et `health.rs` vérifient le harness lui-même (fixtures, jetons, caches, images générées).

### 6.2 Ce qu'on Teste par Couche

| Couche                             | Périmètre                                        | Approche                                         |
| ---------------------------------- | ------------------------------------------------ | ------------------------------------------------ |
| `service.rs`                     | Règles métier, validation, cas limites          | Tests unitaires sur la logique pure, sans base  |
| `repository.rs`                  | Requêtes SQL, contraintes, transactions          | Tests d'intégration sur une base réelle          |
| `handler.rs`                     | Codes HTTP, enveloppe JSON, extracteurs          | Tests d'intégration via `TestApp`              |
| `dto.rs`, `shared/`, `config/` | Sérialisation, parsing, validation des entrées   | Tests unitaires directs                          |

En CI, `backend_unit_tests` et `backend_integration` mesurent chacun la couverture de leurs tests et l'exportent au format lcov. `backend_coverage` attend les deux jobs, fusionne les deux fichiers avec `lcov`, publie le rapport HTML et échoue sous 90 % de lignes couvertes. Ce seuil est la couverture fusionnée mesurée à la livraison de MH-85 (91,3 %), arrondie aux 5 % inférieurs.

### 6.3 Cas à Couvrir par Module

Les chemins des fichiers d'intégration sont relatifs à `backend/tests/integration/`, et ceux des tests unitaires à `backend/src/`.

| Module             | Cas critique                                                                   | Test                                                         |
| ------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `auth`           | OTP expiré                                                                     | `modules/auth/service.rs` (unitaire)                       |
| `auth`           | OTP invalide, dépassement des tentatives                                      | `auth_session.rs`                                          |
| `auth`           | `is_new_user` correct, email inconnu sur `/auth/otp/verify` → aucune ligne `users` | `auth_session.rs`                                    |
| `auth`           | Ticket d'inscription à usage unique, 409 `EMAIL_ALREADY_EXISTS`              | `auth_session.rs`                                          |
| `auth`           | Transaction `create_account` (rollback si l'insert `refresh_tokens` échoue) | `auth_session.rs`                                          |
| `auth`           | Rotation du refresh token, réutilisation d'un token révoqué → révocation de la famille | `auth_session.rs`                                |
| `auth`           | Compte `is_active=false` rejeté sur route protégée                          | `auth_session.rs`                                          |
| `users`          | Cascade `search_vector` sur changement de nom                               | `discovery.rs`                                             |
| `users`          | Suppression de compte → nettoyage du stockage (biens, avatar, pièces d'identité) avant le `DELETE` SQL | `admin_moderation.rs`        |
| `users`          | Remplacement d'avatar → ancien fichier supprimé                              | `user_profile.rs`, `modules/users/service.rs` (unitaire) |
| `owner_requests` | Double demande pending rejetée, forme des pièces (1 PDF ou 2 images)         | `owner_onboarding.rs`                                      |
| `owner_requests` | Pièce refusée → aucune ligne ni aucun fichier persisté                       | `owner_onboarding.rs`                                      |
| `listings`       | Un owner ne modifie que ses propres biens, publication refusée sans photo    | `listing_lifecycle.rs`                                     |
| `listings`       | `GET /search` : `q` vide → feed complet, filtres combinés, pagination, bornes de prix négatives ou inversées rejetées | `discovery.rs` |
| `media`          | Quota de 5 photos, 1re photo en cover et suivantes `is_cover=false`, suppression de la cover bloquée | `listing_lifecycle.rs`       |
| `media`          | Format invalide rejeté par magic bytes (extension trompeuse)                 | `listing_lifecycle.rs`, `shared/file_validation.rs` (unitaire) |
| `contact`        | Téléphone non exposé sans JWT, bien hors visibilité publique → 404            | `contact_reveal.rs`                                        |
| `admin`          | Routes inaccessibles sans rôle admin (403)                                    | `admin_moderation.rs`                                      |
| `admin`          | Lecture d'une pièce d'identité refusée hors rôle admin                        | `owner_onboarding.rs`                                      |

### 6.4 Lancer la Suite en Local

La suite d'intégration a besoin d'un PostgreSQL joignable. Le rôle de `DATABASE_URL` doit pouvoir créer des bases, car `#[sqlx::test]` en crée une par test. Le conteneur `db` de `docker-compose.yml` convient, avec le `DATABASE_URL` de `backend/.env`, si `docker-compose.dev.yml` est activé pour publier son port (cf. §7.4).

```bash
docker compose up -d db
cd backend
cargo test                                   # tests unitaires seuls
cargo test --features integration            # tests unitaires et d'intégration
cargo llvm-cov nextest --features integration --summary-only   # couverture des deux niveaux
```

La dernière commande demande `cargo-llvm-cov` et `cargo-nextest`. Elle compte les lignes à la manière de llvm-cov, qui en retient un peu plus que lcov : le pourcentage local peut s'écarter de quelques dixièmes de celui de la CI (90,6 % contre 91,3 % à MH-85). En CI, `SQLX_OFFLINE=true` fait vérifier les macros `query!` contre le cache `.sqlx/` commité. En local, elles sont vérifiées contre la base de `DATABASE_URL`, qui doit donc être migrée.

---

## 7. Infrastructure Docker

Les fichiers du dépôt font foi. Cette section ne les recopie pas : elle fixe les règles qu'ils doivent respecter.

### 7.1 `backend/Dockerfile`

- Build en plusieurs étapes : `rust:1.97-slim-bookworm` compile le binaire contre le cache `.sqlx/` (`SQLX_OFFLINE=true`), sans base de données.
- Runtime `debian:bookworm-slim`, épinglé par digest, sous l'utilisateur système `backend` (non root).
- L'image fixe `APP_ENV=production` : démarrée sans autre valeur, elle ne passe jamais en mode développement.
- Healthcheck sur `GET /health`.

### 7.2 `frontend/Dockerfile`

- Build `node:22.23-alpine` (`npm ci` puis `npm run build`). `src/shared/api/types.ts` doit déjà être généré dans le contexte de build.
- Runtime `nginxinc/nginx-unprivileged`, épinglé par digest : nginx tourne sous l'utilisateur `nginx` et écoute sur 8080.
- Healthcheck sur `http://127.0.0.1:8080/`. Dans le conteneur, `localhost` se résout en `::1`, où nginx n'écoute pas.

### 7.3 `frontend/nginx.conf`

En production, nginx est le seul point d'entrée. Il sert le build du frontend, `/media/avatars/` et `/media/listings/` depuis le volume `storage_data` monté en lecture seule, et proxifie `/api/` et `/health` vers `backend-prod:3000`.

| Règle | Valeur |
| ----- | ------ |
| Médias | Un `alias` par préfixe public. Le volume contient aussi `owner-requests/*`, donc sa racine n'est jamais aliasée |
| Taille de corps | `client_max_body_size 11m` sur `/api/`, au-dessus de la plus grande limite backend (demande owner, deux documents de 5 MiB). Le backend applique ensuite la limite de chaque route |
| Adresse du backend | Relue auprès du DNS de Docker (`resolver 127.0.0.11 valid=10s`, nom dans une variable) : recréer `backend-prod` peut changer son adresse, et nginx la suit sans redémarrage |
| Version | `server_tokens off` |
| Cache | Pages en `no-cache`, donc revalidées à chaque visite : un `index.html` périmé pointerait vers des fichiers supprimés par le déploiement suivant. `/assets/` en cache un an, car Vite met un hash du contenu dans les noms ; un fichier absent y répond `404`, jamais `index.html` |
| En-têtes | Déclarés au niveau `server` avec `always`, donc présents aussi sur les erreurs : `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security: max-age=31536000`. Une `location` qui déclare son propre `add_header` les perd tous |
| PWA | `location = /manifest.webmanifest` : `default_type application/manifest+json` et `expires -1`. `sw.js` reçoit `Cache-Control: no-cache` de `location /`. Aucun `add_header` dans ces `location` : les en-têtes de sécurité restent hérités |
| CSP | `default-src 'self'`, sans aucun domaine tiers : la police est servie par l'application. Images `'self' data: blob:` pour les aperçus d'upload. `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'` |

TLS n'est pas terminé dans le conteneur : un reverse proxy ou un load balancer en amont s'en charge. La production l'exige, car le cookie `refresh_token` est `Secure`. Le navigateur ignore un en-tête HSTS reçu en HTTP ; il prend effet dès que le site est servi en HTTPS. `includeSubDomains` n'est pas posé tant que les sous-domaines ne sont pas connus.

### 7.4 `docker-compose.yml`

Le fichier racine inclut `backend/compose-backend.yml`, `frontend/compose-frontend.yml` et `monitoring/compose-monitoring.yml`. Le profil `dev` démarre `backend-dev`, `frontend-dev`, `adminer` et `mailhog` ; le profil `prod` démarre `backend-prod`, `frontend-prod`, `prometheus`, `node-exporter` et `grafana`. `db` n'a pas de profil.

`storage-init` s'exécute une fois avant `backend-prod`, puis s'arrête. `backend-dev` tourne en `root` et partage le volume `storage_data` : sans ce passage, `backend-prod` (utilisateur `backend`) ne pourrait pas écrire dans les dossiers créés en dev.

`frontend-prod` a une adresse fixe (`10.213.0.10`) sur le réseau `proxy`, et `backend-prod` ne fait confiance qu'à elle (`TRUSTED_PROXIES`). Un proxy TLS en amont de nginx doit aussi figurer dans `PROD_TRUSTED_PROXIES` (`.env` racine), sinon tous les clients sont comptés sous son adresse.

- Option à préférer : le proxy TLS est un conteneur du réseau `proxy` avec sa propre adresse fixe (par exemple `10.213.0.11`), et `PROD_TRUSTED_PROXIES=10.213.0.10,10.213.0.11`.
- Proxy TLS installé sur l'hôte : nginx le voit sous la passerelle du bridge (`10.213.0.1`). Publier d'abord nginx sur la boucle locale seulement (`"127.0.0.1:80:8080"`) ou filtrer le port 80 par pare-feu (chaîne `DOCKER-USER`, les ports publiés contournant `ufw`).
- Ne jamais faire confiance à une plage large, ni à la passerelle du bridge tant que le port 80 est joignable de l'extérieur : une connexion directe peut arriver sous cette adresse et forger `X-Forwarded-For`.
- Changer le sous-réseau `10.213.0.0/24` (conflit avec un VPN, par exemple) impose de changer ensemble l'`ipv4_address` de nginx et la valeur par défaut de `PROD_TRUSTED_PROXIES`.

En production, seul nginx publie un port joignable depuis l'extérieur de l'hôte. `grafana` ne publie que sur `127.0.0.1`, et `db` ne publie rien.

`docker-compose.dev.yml` publie le port de `db` sur un poste de développement. Il s'active par `COMPOSE_FILE=docker-compose.yml:docker-compose.dev.yml` dans le `.env` racine, jamais sur le serveur de production. Il ne s'appelle pas `docker-compose.override.yml`, que Compose chargerait aussi en production.

| Service | Port publié | Raison |
| ------- | ----------- | ------ |
| `db` | `127.0.0.1:5432` en dev, aucun en production | Publié par `docker-compose.dev.yml`. Joignable par un `cargo run` sur l'hôte, pas par les autres machines |
| `adminer`, `mailhog` | `127.0.0.1:8081`, `127.0.0.1:8025`, `127.0.0.1:1025` | Mailhog affiche les codes OTP : ouvert sur le réseau, il donnerait accès à tous les comptes de dev |
| `backend-dev` | `127.0.0.1`, port aléatoire | `frontend-dev` le joint par le réseau compose |
| `frontend-dev` | `127.0.0.1:5173` | Serveur Vite |
| `backend-prod` | aucun | nginx le joint par le réseau compose. Publié, il contournerait nginx et ses en-têtes |
| `frontend-prod` | `80` vers `8080` | Seul point d'entrée |
| `prometheus`, `node-exporter` | aucun | Joints par le réseau `monitoring` |
| `grafana` | `127.0.0.1:3001` | Consulté par tunnel SSH, jamais depuis le réseau |

**Métriques.** Le backend sert `GET /metrics` sur `METRICS_ADDR` (`0.0.0.0:9000` dans `backend-prod`), un port distinct de l'API que nginx ne proxifie pas. Exposé :

| Métrique | Type | Labels |
| -------- | ---- | ------ |
| `http_requests_total` | compteur | `method`, `route`, `status` |
| `http_responses_total` | compteur, à 0 dès le démarrage pour chaque classe | `class` (`1xx` à `5xx`) |
| `http_request_duration_seconds` | histogramme (5 ms à 30 s) | `method`, `route` |
| `email_sends_total` | compteur, à 0 dès le démarrage pour chaque paire | `template`, `outcome` (`sent`, `failed`) |
| `db_pool_connections` | jauge, échantillonnée toutes les 10 s | `state` (`idle`, `in_use`) |
| `db_pool_max_connections` | jauge, limite du pool | — |
| `db_up` | jauge, sondée toutes les 10 s : 1 si PostgreSQL répond à `SELECT 1` en 2 s, 0 sinon | — |
| `process_start_time_seconds` | jauge | — |

`route` vaut le modèle de route (`/api/v1/listings/{id}`), ou `unmatched` si aucune route ne correspond. Une méthode hors des neuf méthodes standard vaut `OTHER`. Aucun label ne porte d'identifiant d'utilisateur, d'e-mail ou de requête. La couche est la plus externe : les `429` du rate limit et les réponses de la CORS sont comptés. Une requête sans réponse l'est aussi : `499` si la connexion se ferme avant (client parti, ou nginx qui abandonne une réponse trop lente), `500` si le handler panique. Le pool ouvre ses connexions à la demande : il est saturé quand `in_use` atteint `db_pool_max_connections`, pas dès que `idle` vaut 0. `sent` signifie que le relais a accepté le message ; un échec de rendu, une adresse invalide, un refus du relais ou un délai dépassé comptent `failed`.

`http_responses_total` sert aux alertes : `http_requests_total` ne crée une série `500` qu'à la première erreur, et `increase()` ignore cette première salve. `db_up` garde sa valeur quand le pool est saturé, car la sonde n'atteint alors pas la base. `GET /health` a le même délai de 2 s, sous les 3 s du healthcheck Docker : une base figée y donne un `503`.

**Monitoring.** Prometheus interroge le backend, `node-exporter` et lui-même toutes les 15 s. Il garde 30 jours de données, 2 GB au plus. `node-exporter` lit l'espace de noms PID et la racine de l'hôte en lecture seule (`--path.rootfs`) : CPU, mémoire et disques de l'hôte, dont celui du volume `storage_data`. La racine est montée en `ro,rslave` par défaut ; Docker Desktop (macOS) refuse `rslave`, on y met `NODE_EXPORTER_ROOTFS_MOUNT_OPTIONS=ro` dans le `.env` racine. Grafana reçoit sa source Prometheus par provisioning (`monitoring/grafana/provisioning/`) et ses identifiants admin par `monitoring/grafana.env`.

**Alertes.** Grafana évalue les règles chaque minute et écrit au groupe Telegram de l'équipe. Règles, contact, politique et modèle de message sont dans `monitoring/grafana/provisioning/alerting/`.

| Alerte | Condition | Délai |
| ------ | --------- | ----- |
| Backend injoignable | `up` du backend à 0, donnée absente ou requête en échec | 1 min |
| Base de données injoignable | `db_up` à 0 | 1 min |
| Erreurs serveur | au moins 5 réponses 5xx et plus de 5 % des requêtes | fenêtre de 5 min |
| Envoi d'emails en panne | au moins 3 envois échoués | fenêtre de 10 min |
| Pool de connexions saturé | `in_use` atteint la limite du pool | 5 min |
| Redémarrages en boucle | plus de 2 redémarrages | fenêtre de 15 min |
| Métriques du serveur absentes | `up` de `node-exporter` à 0 | 5 min |
| Disque presque plein | plus de 85 % utilisés, une alerte par disque | 10 min |
| Mémoire faible | moins de 10 % disponibles | 10 min |

Une fenêtre compte des événements et l'alerte part dès le seuil franchi ; un délai exige que l'état dure. Seule « Backend injoignable » se déclenche sur une donnée absente ou une requête en échec : arrêter Prometheus produit donc une seule alerte. Les autres gardent leur dernier état quand la requête échoue, pour ne pas annoncer une fausse résolution.

Toutes les alertes forment un groupe : celles qui partent ensemble tiennent dans un message. Une alerte toujours active est rappelée toutes les 4 heures. Le message est renvoyé en entier, alertes déjà actives comprises, quand une alerte s'ajoute au groupe ou se résout. Le lien du message ouvre `http://127.0.0.1:3001`, donc à travers le tunnel SSH : `ssh -L 3001:127.0.0.1:3001 <serveur>`.

Le tableau de bord « Santé de MyHouse » (`monitoring/grafana/provisioning/dashboards/`) est en lecture seule dans Grafana : il se modifie dans le dépôt, puis par un redémarrage du conteneur.

**Isolation du monitoring.** `prometheus`, `node-exporter` et `grafana` sont sur un réseau `monitoring` distinct ; seul `backend-prod` est aussi sur le réseau par défaut. nginx ne joint donc pas Prometheus, qui n'a pas d'authentification, et Grafana ne joint pas PostgreSQL. Les trois services tournent sans capability Linux, avec `no-new-privileges` et un plafond mémoire (512 MB pour Prometheus et Grafana, 128 MB pour `node-exporter`), pour qu'une requête lourde ne prive pas le backend ou la base de mémoire. Grafana n'envoie ni statistiques d'usage, ni recherche de mises à jour, ni requête Gravatar. L'image est `grafana/grafana` : le dépôt `grafana/grafana-oss` ne reçoit plus de versions.

**Logs.** Chaque conteneur utilise le pilote `json-file` avec rotation : 10 MB par fichier, 3 fichiers.

`postgres` et les images du monitoring sont épinglés par tag et digest, `adminer` et `mailhog` par tag de version. Chaque mois, Dependabot (`.github/dependabot.yml`) propose la mise à jour des images et des actions CI, épinglées par SHA.

---

## 8. Variables d'Environnement

Fichier de référence : `backend/.env.example`

```bash
# ── Application ──────────────────────────────────────────────
APP_PORT=3000
APP_ENV=development           # obligatoire : development | staging | production
RUST_LOG=info
METRICS_ADDR=127.0.0.1:9000   # obligatoire ; IP:port de GET /metrics, distinct d'APP_PORT ;
                                # backend-prod le force à 0.0.0.0:9000, non publié (cf. §7.4)

# ── Base de données ──────────────────────────────────────────
DATABASE_URL=postgresql://myhouse:myhouse@postgres:5432/myhouse

# ── JWT ──────────────────────────────────────────────────────
JWT_SECRET=<minimum_256_bits_random_string>
JWT_ACCESS_TTL_SECONDS=900    # 15 minutes
JWT_REFRESH_TTL_DAYS=30

# ── OTP ──────────────────────────────────────────────────────
OTP_TTL_SECONDS=600           # 10 minutes
OTP_MAX_ATTEMPTS=3
OTP_RATE_LIMIT_SECONDS=60     # 1 demande OTP / 60s par email

# ── Storage ──────────────────────────────────────────────────
STORAGE_PROVIDER=local         # seule valeur acceptée au MVP, s3 est refusé au démarrage ;
                                # le trait StorageProvider permettra de brancher MinIO ou S3 en V2
LOCAL_STORAGE_PATH=/app/storage
PUBLIC_MEDIA_BASE_URL=/media   # chemin relatif à l'origine — préfixe des URLs publiques générées (listings, avatars)

# Object Storage V2 — réservé, non utilisé tant que STORAGE_PROVIDER=local
AWS_REGION=eu-west-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
STORAGE_BUCKET=myhouse

# ── Cookies ──────────────────────────────────────────────────
COOKIE_DOMAIN=localhost        # domaine du cookie refresh_token (httpOnly, Secure, SameSite=Strict)

# ── CORS ─────────────────────────────────────────────────────
ALLOWED_ORIGINS=http://localhost,http://localhost:5173   # obligatoire ; liste séparée par des virgules
                                # chaque origine commence par http:// ou https://, sans slash final ;
                                # une entrée vide (virgule en trop) bloque le démarrage

# ── Email ────────────────────────────────────────────────────
SMTP_HOST=localhost
SMTP_PORT=1025                 # toujours utilisé tel quel, quel que soit SMTP_SECURITY
SMTP_SECURITY=none             # none | starttls | tls (TLS implicite) — défaut none
SMTP_USERNAME=                 # les deux ou aucun — obligatoires en staging/production
SMTP_PASSWORD=
SMTP_FROM=noreply@myhouse.app
ADMIN_NOTIFICATION_EMAIL=admin@myhouse.app     # destinataire fixe — admin unique au MVP (cf. §3bis.2)

# ── Admin Bootstrap ──────────────────────────────────────────
ADMIN_BOOTSTRAP_EMAIL=admin@myhouse.app # email du compte admin unique, créé au démarrage si absent en DB ; requis si ON_STARTUP=true
ADMIN_BOOTSTRAP_PASSWORD=change-me-admin-password # requis si ON_STARTUP=true ; haché Argon2id ; hors dev : ≥ 12 caractères et différent de cette valeur
ADMIN_BOOTSTRAP_ON_STARTUP=true # si true, crée l'admin au boot, ou lui pose un mot de passe s'il n'en a pas (jamais d'écrasement)

# ── Rate limiting générique ──────────────────────────────────
RATE_LIMIT_MAX_REQUESTS=100     # obligatoire, > 0 ; requêtes par IP et par fenêtre (distinct de OTP_RATE_LIMIT_SECONDS)
RATE_LIMIT_WINDOW_SECONDS=60    # obligatoire, > 0
TRUSTED_PROXIES=                # obligatoire ; IP/CIDR dont X-Forwarded-For est cru ; vide admis en development seulement (IP du pair)
                                # en staging/prod : vide, le backend refuse de démarrer ; la plage la plus étroite couvrant les proxys ;
                                # compose fixe l'adresse de nginx pour backend-prod (cf. §7.4)

# ── Révélation du contact ────────────────────────────────────
CONTACT_REVEAL_MAX_PER_WINDOW=30      # obligatoire, > 0 ; biens distincts révélés par utilisateur et par fenêtre (cf. §4.6)
CONTACT_REVEAL_WINDOW_SECONDS=28800   # obligatoire, > 0 ; 8 heures

# ── E-mails par IP cliente ───────────────────────────────────
OTP_REQUESTS_PER_IP_PER_HOUR=20       # facultatif, > 0 ; demandes OTP par IP et par heure, toutes adresses (cf. §4.1)
CONTACT_MESSAGES_PER_IP_PER_HOUR=3    # facultatif, > 0 ; messages de la page Contact par IP et par heure (cf. §4.6)
```

Grafana lit ses identifiants admin, sa clé de chiffrement et le bot Telegram dans `monitoring/grafana.env` (modèle : `monitoring/grafana.env.example`), chargé par le seul service `grafana` :

```bash
GF_SECURITY_ADMIN_USER=admin          # obligatoire
GF_SECURITY_ADMIN_PASSWORD=<secret>   # obligatoire ; vide, le conteneur refuse de démarrer
GF_SECURITY_SECRET_KEY=<secret>       # obligatoire, 32 caractères au moins ; chiffre les secrets stockés par Grafana, dont le jeton du bot
                                      # openssl rand -hex 32 ; à conserver : la changer rend ces secrets illisibles
TELEGRAM_BOT_TOKEN=                   # bot créé avec @BotFather ; vide, Grafana démarre avec un avertissement
TELEGRAM_CHAT_ID=                     # groupe de l'équipe, nombre négatif ; vide, aucune alerte n'est envoyée
```

Les identifiants admin ne servent qu'à la création du volume `grafana_data`. Ensuite, le mot de passe se change dans Grafana ou par `grafana cli admin reset-admin-password`.

`APP_ENV` n'a pas de valeur par défaut : sans elle, le backend refuse de démarrer. `cargo run` et `cargo test` reçoivent `development` par `backend/.cargo/config.toml`, et l'image runtime fixe `production`. Swagger UI et `/api/docs/openapi.json` ne sont servis qu'en `development`.

La CORS autorise les méthodes `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, les en-têtes `Authorization` et `Content-Type`, et les credentials (cookie `refresh_token`). Seules les origines d'`ALLOWED_ORIGINS` sont acceptées.

---

## 9. Exclusions MVP

| Feature                       | Module concerné         | Cible                  |
| ----------------------------- | ------------------------ | ---------------------- |
| Messagerie in-app             | `contact`              | V2                     |
| Notifications push (FCM/APNs) | `notifications`        | V2                     |
| Carte et géolocalisation     | `listings`             | V2                     |
| Favoris                       | Nouveau module           | V2                     |
| OAuth (Google, Facebook)      | `auth`                 | V2                     |
| Application mobile native     | —                       | V2                     |
| Tableau de bord admin complet | `admin`                | V2                     |
| Signalement d'un bien (« Report this listing ») et file de signalements admin | `listings`, `admin` | V2 |
| Redis                         | `infra`                | V2 si moka insuffisant |
| Stockage S3-compatible (MinIO/AWS S3) | `infra/storage` | V2 — `LocalFsStorage` au MVP |
| Conformité RGPD complète    | Transverse               | Avant go-live EU       |
| Analytics et reporting        | Nouveau module           | V2                     |
| Rappel mensuel disponibilité (LIST-03) | `listings`, `notifications` | V2 — nécessite tâche planifiée, hors scope MVP (cf. ARCHITECTURE.md R-10) |
| Notifications in-app           | `notifications`         | V2 — email uniquement au MVP (cf. §3bis) |

---

## Historique des Révisions

| Version | Date      | Description                                                             |
| ------- | --------- | ----------------------------------------------------------------------- |
| 1.0     | Juin 2025 | Document initial — issu de la refactorisation ARCHITECTURE_MVP.md v2.0 |
| 1.1     | Juin 2026 | Renommage `seeker`, `LocalFsStorage` MVP, owner-request enrichi (identité + documents), rotation refresh token + cookie httpOnly, `is_active` à chaque requête, avatar en scope, `/health`, graceful shutdown |
| 1.2     | Août 2026 | Correction pagination feed (20/page uniforme), sélection automatique de la cover photo au premier upload, nouvelle section Stack de Notification (§3bis) bout-en-bout, admin unique + bootstrap documentés, rappel mensuel disponibilité (LIST-03) formellement différé en V2 |
| 1.3     | Novembre 2026 | MH-68, alignement sur le code après EP-09 et EP-10. §1.1/§1.2 : arbres tels que construits (pas de module `search`, `GET /search` servi par `listings` ; module `owner_requests` ; `features/search/` et `Checkbox` partagée). §2.2 : `published_at`, `currency`, `immutable_unaccent` et `idx_listings_city_normalized`, libellés de type français et anglais dans `search_vector` (MH-66). §3.1 : appelants du `StorageProvider` (avatar et pièces d'identité hors `media`). §4.3 : filtres `neighborhood` et `status`, `type` répétable, visibilité publique, prix en XAF, endpoints `POST`, `PUT`, `PATCH status`, `DELETE`, `publish`, `cover`, `media/order` et `/users/me/listings`, règles de validation. §4.4 : contrat de MH-64-BE. §8 : `ALLOWED_ORIGINS`, rate-limit générique, `TRUSTED_PROXIES`. Fichier renommé sans numéro de version |
| 1.4     | Novembre 2026 | MH-71, livraison de l'EP-11 (Contact). §1.1/§1.2 : module `contact` et `features/contact/` tels que construits, `useLoginPath` et `returnTo` (MH-70). §4.6 : réponse avec `phone` et `secondary_phone` et origine de ce dernier, conditions de révélation, cas 401, 403, 404 et 429 `CONTACT_RATE_LIMITED` avec `Retry-After`, plafond par utilisateur. §8 : `CONTACT_REVEAL_MAX_PER_WINDOW` et `CONTACT_REVEAL_WINDOW_SECONDS` |
| 1.5     | Novembre 2026 | MH-71 (#208), plafond de révélations aligné sur la règle retenue. §1.1 : `contact::service` lit d'abord, compte ensuite. §4.6 : 30 biens distincts par 8 h, fenêtre ouverte par la première révélation comptée, un bien déjà révélé ne compte pas et reste accessible au plafond, un `404` n'ouvre pas de fenêtre. §8 : description de `CONTACT_REVEAL_MAX_PER_WINDOW` |
| 1.6     | Novembre 2026 | MH-76, livraison de l'EP-12 (modération admin). §1.1 : routes admin dans `listings` et `users`, `admin` limité aux demandes owner. §1.2 : pages et hooks admin dans `features/admin/`, redirection du compte suspendu, helpers déplacés vers `shared/`. §2.2 : renvoi à la règle de visibilité. §4.1 : `ACCOUNT_SUSPENDED` sur `/auth/otp/verify` et `/auth/refresh`. §4.3, §4.4 et §4.6 : la visibilité publique exige un owner actif au rôle `owner`. §4.7 : contrat complet des sept routes de modération (filtres, valeurs de `visibility`, `ADMIN_ACCOUNT_PROTECTED`, `NOT_AN_OWNER`) et des quatre routes de demandes owner. §4.2bis : rôles réellement admis pour `POST /owner-requests`. §9 : signalement d'un bien en V2 |
| 1.7     | Novembre 2026 | MH-77, corrections de l'audit de sécurité du 12 novembre 2026. §1.1 : `middleware/timeout.rs`, `shared/image_processing.rs`, `shared/pii.rs`, `AppPath`, nouvelles migrations, `/health/storage` retiré, Swagger UI en `development` seulement. §2.2 et §2.3 : contrainte `users_email_canonical`, rétention et index de `refresh_tokens`. §3.1 : `local` seule valeur de `STORAGE_PROVIDER`, ré-encodage des images publiques, remplacement d'avatar sous verrou. §3bis.1 : e-mails envoyés en tâche de fond, adresse masquée dans les logs. §4 : erreurs communes, délais du serveur, caractères de contrôle. §4.1 : normalisation de l'e-mail, `422` sur `/auth/otp/request`, délai OTP croissant. §4.2 et §4.5 : extension des images ré-encodées. §4.2bis : dimensions des images et nom d'origine des pièces d'identité. §4.3 : la route cover renvoie l'enveloppe `error`. §7 : renvoi aux fichiers du dépôt, règles nginx (en-têtes, CSP, `11m`, non root), ports publiés, TLS en amont. §8 : `APP_ENV` obligatoire, `s3` refusé, `TRUSTED_PROXIES` en production |
| 1.8     | Novembre 2026 | MH-85, stratégie de tests alignée sur la suite livrée par l'EP-14. §6.1 : tests unitaires sans repository mocké, tests d'intégration derrière la feature `integration` avec une base par test, fichier de test par ticket de flux. §6.2 : lignes « repository mocké via trait » et `axum::test` remplacées, seuil de couverture à 90 % de lignes. §6.3 : chaque cas critique renvoie à son fichier de test. §6.4 : lancer la suite en local |
| 1.9     | Décembre 2026 | MH-87, métriques et monitoring. §1.1 : `middleware/metrics.rs` et `infra/metrics.rs`. §7.4 : services `prometheus`, `node-exporter` et `grafana` du profil `prod`, ports publiés, métriques exposées, rétention, rotation des logs. §8 : `METRICS_ADDR` et identifiants Grafana |
| 1.10    | Décembre 2026 | MH-88, alertes Telegram et tableau de bord. §7.3 : nginx relit l'adresse du backend. §7.4 : neuf règles d'alerte, regroupement, rappel, métriques `http_responses_total` et `db_up`, `GET /health` borné à 2 s. §8 : `GF_SECURITY_SECRET_KEY`, `TELEGRAM_BOT_TOKEN` et `TELEGRAM_CHAT_ID` |
| 1.11    | Décembre 2026 | MH-94, EP-15 (mobile et application installable). §1.1 : migrations manquantes, dont la version carte des photos. §1.2 : fichiers de l'interface mobile. §1.3 : PWA, zoom et écran tactile, stockage `mh.pendingOtp`. §7.3 : en-têtes du manifeste et du service worker, CSP sans Google Fonts |
