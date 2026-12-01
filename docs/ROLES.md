# Rôles et accès

Les comptes sont créés et modifiés par un administrateur depuis la page Utilisateurs.

- **Administrateur** : accès à toutes les fonctionnalités, y compris la gestion des comptes.
- **Technicien** : accès aux fonctionnalités opérationnelles selon les permissions des API.
- **Invité** : consultation du tableau de bord agrégé et des équipements uniquement.

Le compte invité est en lecture seule. Il ne voit ni les informations d'affectation nominatives, ni les numéros de série, les données d'achat, les fournisseurs, les notes, les maintenances, les interventions ou les alertes. Les autres pages et API lui sont interdites; les API des équipements refusent également toute écriture.

## Configuration du secret JWT

L'application doit recevoir `JWT_SECRET` depuis la configuration sécurisée de son environnement de déploiement. Utiliser une valeur aléatoire d'au moins 32 octets et ne pas la préfixer avec `NEXT_PUBLIC_`. L'authentification échoue explicitement si ce secret est absent; aucun secret de secours n'est utilisé.
