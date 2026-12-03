# DESIGN.md — LogiCam.io (Gestion de Flotte)

## 1. Identité & Intention
- **Produit** : Application quotidienne de suivi et gestion de flotte poids lourds (attelages tracteurs-remorques, pannes, maintenance, chauffeurs).
- **Utilisateurs** : Exploitants, chefs de parc, agents terrain et dirigeants de transport — **dont une grande partie est peu à l'aise avec l'informatique**.
- **Direction (3 mots)** : **Rassurant, Clair, Direct**
- **Ce que le produit N'EST PAS** : Un « terminal de hacker », un cockpit aéronautique surchargé de voyants clignotants, ou un tableau Excel géant plein de jargon technique.

## 2. Tokens Visuels
- **Thème** : Mode sombre doux et apaisé (slate profond `#0f172a` / `#1e293b`, jamais noir pur agressif) avec hiérarchie de surfaces nette, ou futur mode clair optionnel.
  - Surface de fond : `#0b1326` (canvas)
  - Surface carte / panneau : `#131b2e` (bordure discrète `1px solid #1e293b` / `rgba(148,163,184,0.16)`)
  - Surface élevée (hover / actif) : `#1c263f`
- **Texte** :
  - Principal : `#f1f5f9` (contraste élevé, lisible sans fatigue)
  - Secondaire : `#94a3b8` (métadonnées, sous-titres)
- **Couleur d'accent (action primaire)** : Orange LogiCam `#ff8c00` (texte noir `#0f172a` dessus).
  - **Règle stricte** : **1 seul bouton primaire orange par écran** pour guider l'œil sans hésitation.
- **Sémantique** :
  - En service / Prêt : `#34d399` (emerald-400)
  - Maintenance / Attention : `#fbbf24` (amber-400)
  - En panne / Urgent : `#f87171` (red-400)
- **Typographie** :
  - **Interface générale (titres, menus, boutons, libellés, textes)** : `Geist` / sans-serif humaine (`font-sans`).
  - **Police monospace (`font-mono` / JetBrains Mono)** : **STRICTEMENT réservée** aux plaques d'immatriculation, numéros d'ordre et chiffres tabulaires (`tabular-nums`). Ne jamais l'utiliser pour des phrases, titres ou boutons.
- **Espacements & Rayons** :
  - Grille 4px/8px, aération généreuse (`p-5`, `gap-5`).
  - Rayons doux (`rounded-lg` pour les boutons/inputs, `rounded-xl` pour les cartes et panneaux).

## 3. Composants & Micro-interactions
- **Règle d'animation** : Uniquement fonctionnelle (transitions de 150–200ms sur hover/ouverture d'accordéon/modales). **Zéro `animate-pulse` permanent** qui crée du stress visuel.
- **Divulgation progressive** :
  - Montrer d'abord l'essentiel (plaque, chauffeur, état).
  - Cacher les actions rares (`Importer Excel`, `+ Véhicule`) dans un menu secondaire ou un espace dédié.
  - Ne jamais dupliquer un même filtre ou un même bouton à deux endroits sur le même écran.
- **États obligatoires** : Loading sobre, états vides rassurants avec une action claire, messages d'erreur en français simple.

## 4. Garde-fous
- **Microcopy humaine** : Français simple, orienté action, zéro jargon (« Suivi de vos camions » plutôt que « Supervision opérationnelle en temps réel » ; pas de « Industrial OS v0.1.0 »).
- **Accessibilité** : Contrastes WCAG 2.1 AA (≥ 4.5:1), focus clavier visible (`focus-visible:ring-2 focus-visible:ring-[#ff8c00]`), cibles cliquables confortables (≥ 40px).
- **Anti-patterns interdits** : Double CTA primaire, filtres redondants, ombres néon (`shadow-[0_0_15px_...]`), `uppercase` abusif sur des phrases entières.
