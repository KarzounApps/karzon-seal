# Security Policy

## Supported Versions

Security fixes are applied to the latest release on the `main` branch.

| Version | Supported |
| ------- | --------- |
| `1.x`   | Yes       |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

If you discover a security vulnerability in Karzoun Seal, please report it privately using one of the following channels:

1. **GitHub Private Vulnerability Reporting**: Use the **Security -> Advisories -> Report a vulnerability** button on the repository.
2. **Direct Contact**: Email the Karzoun Chat security team at `security@karzon.chat` (replace with your organization's security contact when self-hosting or forking).

Please include:

- A clear description of the vulnerability and potential impact
- Steps to reproduce or a minimal proof of concept
- Affected files, endpoints, or deployment configurations
- Any suggested remediation if known

### Response Expectations

- Acknowledgement of receipt within **48 hours**
- Initial severity assessment and remediation plan within **5 business days**
- Coordinated disclosure after a fix is released

## Security Scope & Honest Limitations

Karzoun Seal is a **stateless, server-encrypted** secret-sharing service. By design:

- The server briefly processes plaintext secrets in memory during `POST /api/seal` and `POST /api/unseal`. It is **not** end-to-end encrypted or zero-knowledge.
- Links can be opened multiple times until expiration because the service retains zero persistent state.
- This project has **not** undergone an independent third-party cryptographic or penetration audit.

Reports addressing cryptographic flaws, AAD/nonce weaknesses, XSS/CSP bypasses, header leakage, origin bypasses, denial-of-service payload handling, or unintended logging of sensitive data are strictly in scope and deeply appreciated.
