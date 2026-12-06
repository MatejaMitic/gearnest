# Security and deployment notes

This is a local educational application. Its published seed accounts and plain HTTP configuration support a demonstration on a trusted local machine or network. It is not configured as a public internet service.

The API checks roles and ownership, derives password verifiers using scrypt with salts, validates JPEG/PNG evidence through ImageIO, and protects photographs through authenticated routes. SQLite transactions and idempotency keys keep related changes consistent. The iOS client stores session material in Keychain.

Before any internet deployment, replace the published demo accounts, terminate HTTPS, review transport settings, authentication/session controls, request limits, backups and access to the database. A database contains contact details, session state and photographs; keep it out of Git and restrict local file access.

Do not put real credentials or personal evidence in an issue or pull request. For a sensitive finding, use GitHub's private vulnerability reporting if enabled or contact the repository owner privately. A redacted reproduction against a fresh temporary database is preferred.

The application enforces new-camera capture in the native return flow. The server validates image content; it cannot independently prove the physical origin of arbitrary client-supplied bytes. Real camera, permission, Keychain and LAN behavior must be checked on a device.
