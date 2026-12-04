import type { Translations } from './types';

export const en: Translations = {
  meta: {
    appName: 'Karzoun Seal',
    brandPrimary: 'Karzoun',
    brandBadge: 'SEAL',
    appByline: 'by Karzoun Chat',
    pageTitleCreate: 'Karzoun Seal — Encrypted, Expiring Secret Links',
    pageTitleReveal: 'Reveal Secret — Karzoun Seal',
    pageTitlePrivacy: 'Privacy & Security — Karzoun Seal',
  },
  nav: {
    skipToContent: 'Skip to main content',
    homeAriaLabel: 'Karzoun Seal home',
    privacyLink: 'Privacy & Security',
    githubLink: 'GitHub',
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
    languageToggleLabel: 'Switch language to Arabic',
    languageToggleText: 'العربية',
  },
  hero: {
    badge: 'Zero Storage · Stateless AES-256-GCM',
    title: 'Share sensitive secrets with expiring links',
    subtitle:
      'A safer alternative to pasting passwords, API keys, and tokens into chat or email. Secrets are sealed into encrypted links with zero database storage.',
  },
  create: {
    secretLabel: 'Secret content',
    secretPlaceholder: 'Paste a password, API key, access token, or private note...',
    secretHint: (limit) =>
      `Never stored in any database or browser storage. Paste text or drop a small file (.csv, .env, .txt, .json) up to ${limit} bytes.`,
    importFileButton: 'Import file',
    importFileHint:
      'Load a small .csv, .env, .txt, or .json file directly without using the clipboard',
    dropOverlayText: 'Drop your text file here to load it into memory',
    removeFileLabel: 'Detach imported filename',
    fileErrors: {
      FILE_EMPTY: 'The selected file is empty.',
      FILE_TOO_LARGE: (limit) =>
        `This file exceeds the ${limit}-byte stateless link limit. Only small text credential files (such as AWS .csv or .env files) are supported.`,
      FILE_BINARY:
        'Only plain UTF-8 text files (.csv, .env, .txt, .json, .pem) are supported — binary files cannot be sealed.',
    },
    byteCounter: (used, limit) => `${used} / ${limit} bytes`,
    limitExceeded: (limit) =>
      `Secret exceeds the ${limit}-byte limit. Shorten the text to continue.`,
    expirationLabel: 'Link expiration',
    ttlOptions: {
      3600: '1 hour',
      21600: '6 hours',
      43200: '12 hours',
      86400: '24 hours',
    },
    submitButton: 'Create Secure Link',
    submittingButton: 'Sealing secret...',
    defaultNote:
      'Links remain valid until expiration and can be opened multiple times before they expire.',
  },
  result: {
    badge: 'Encrypted Link Ready',
    title: 'Your secure link has been created',
    subtitle:
      'Copy and send this link to your recipient. The secret is sealed inside the URL fragment.',
    linkLabel: 'Shareable secret link',
    copyLinkButton: 'Copy Link',
    copiedLinkButton: 'Link Copied',
    expiresLabel: 'Expires on',
    multiUseNotice:
      'Anyone with this link can reveal the secret until expiration. Send it carefully and clear your clipboard if needed.',
    createAnotherButton: 'Create Another Secret',
  },
  reveal: {
    lockedBadge: 'Encrypted Secret',
    lockedTitle: 'Someone shared a secret with you',
    lockedDescription:
      'Secrets are never decrypted automatically when opening a link. Click below when you are ready to view it.',
    revealButton: 'Reveal Secret',
    revealingButton: 'Decrypting...',
    noAutoDecryptHint:
      'The token stays in your URL fragment and is submitted securely via HTTPS POST.',
    revealedBadge: 'Decrypted Secret',
    revealedTitle: 'Secret revealed',
    secretLabel: 'Decrypted plaintext secret',
    copySecretButton: 'Copy Secret',
    copiedSecretButton: 'Secret Copied',
    downloadFileButton: 'Download',
    downloadNotice: 'Downloading saves a local copy to your device — delete it after use.',
    maskSecretButton: 'Hide',
    showSecretButton: 'Show',
    expiresAtLabel: 'Valid until',
    clearAndNewButton: 'Clear & Create New Link',
    expiredTitle: 'This secret link has expired',
    expiredDescription:
      'The expiration period enforced by the server has passed. Ask the sender to generate a new link if you still need this information.',
    invalidTitle: 'This secret link is invalid',
    invalidDescription:
      'The link may be incomplete, truncated, corrupted, or encrypted with a retired key. Check that you copied the full URL including the part after "#".',
    createNewButton: 'Create a New Secret Link',
  },
  howItWorks: {
    title: 'How Karzoun Seal works',
    steps: [
      {
        title: '1. Seal with AES-256-GCM',
        description:
          'Your secret and expiration time are encrypted on the server using a unique 96-bit nonce and authenticated encryption.',
      },
      {
        title: '2. Share a self-contained link',
        description:
          'The encrypted token lives inside the URL fragment (#/secret/...). Nothing is saved to a database, KV store, or log.',
      },
      {
        title: '3. Expire automatically',
        description:
          'Recipients explicitly click Reveal Secret to decrypt via POST. Once server time passes expiration, the link is permanently rejected.',
      },
    ],
    privacyCta: 'Read our full Privacy & Security transparency guide',
  },
  privacy: {
    backToApp: 'Back to Karzoun Seal',
    badge: 'Transparency & Security Architecture',
    title: 'Privacy & Security',
    subtitle:
      'Plain, honest documentation of what Karzoun Seal protects, how it works, and its exact security boundaries.',
    sections: {
      statelessTitle: 'Completely stateless — zero user data storage',
      statelessBody:
        'Karzoun Seal runs without a database, Redis, KV store, file storage, user accounts, sessions, cookies, analytics, or third-party scripts. Secrets, generated tokens, and sharing history are never persisted by the application or written to application logs.',
      howTokensWorkTitle: 'Self-contained encrypted links',
      howTokensWorkBody:
        'When you create a link, the server encrypts your secret alongside its expiration timestamp using AES-256-GCM with a freshly generated 96-bit nonce and a server-side master encryption key. The resulting Base64URL token is placed in the URL fragment (#/secret/...), which browsers do not transmit in standard HTTP GET requests or referrer headers.',
      importantLimitsTitle: 'Important security boundaries to understand',
      importantLimitsItems: [
        'Not end-to-end encrypted or zero-knowledge: The server processes plaintext secrets briefly in memory during encryption (/api/seal) and decryption (/api/unseal).',
        'Bearer-link access model: Anyone who possesses a valid link can retrieve its secret before expiration.',
        'Multiple reads before expiration: Because the architecture has zero persistent state, links are intentionally not single-use and can be opened multiple times until they expire.',
        'Expiration stops future retrieval only: Once a recipient views or copies a secret, expiration cannot erase copies they already saved.',
        'Master key risk: If an encryption key were compromised, unexpired or previously captured tokens encrypted with that key could be decrypted. Versioned tokens support regular key rotation.',
        'Operational infrastructure metadata: While Karzoun Seal stores no user data, hosting and network infrastructure (such as Cloudflare edge networks or self-hosted reverse proxies) may process standard operational metadata like IP addresses and TLS connection logs.',
      ],
      bestPracticesTitle: 'Recommended usage practices',
      bestPracticesItems: [
        'Choose the shortest expiration window your recipient reasonably needs.',
        'Rotate credentials immediately if a secret link is sent to the wrong person or channel.',
        'Self-host Karzoun Seal on your own Cloudflare account or Docker host for internal organizational use.',
      ],
    },
  },
  errors: {
    BAD_REQUEST: 'The request could not be processed. Please check your input and try again.',
    UNSUPPORTED_MEDIA_TYPE: 'Unsupported request format.',
    METHOD_NOT_ALLOWED: 'This operation is not allowed.',
    FORBIDDEN_ORIGIN: 'Cross-origin requests are blocked for your security.',
    PAYLOAD_TOO_LARGE: 'The payload is too large. Please shorten your secret.',
    SECRET_EMPTY: 'Please enter a secret before creating a link.',
    SECRET_TOO_LARGE: 'Your secret exceeds the maximum allowed byte size.',
    INVALID_FILENAME: 'The filename contains unsupported characters.',
    INVALID_TTL: 'Please select a valid expiration period.',
    INVALID_TOKEN: 'This secret link is invalid or has been tampered with.',
    TOKEN_EXPIRED: 'This secret link has expired.',
    NOT_FOUND: 'The requested service endpoint was not found.',
    CONFIGURATION_ERROR: 'The server encryption key is not configured. Contact the administrator.',
    INTERNAL_ERROR: 'An unexpected error occurred. Please try again.',
    NETWORK_ERROR: 'Unable to reach the server. Check your connection and try again.',
  },
  footer: {
    tagline: 'Karzoun Seal — Built by Karzoun Chat for simple, stateless secret sharing.',
    openSource: 'MIT Open Source',
    privacy: 'Privacy & Security',
    github: 'Source on GitHub',
    product: 'Karzoun Chat',
  },
};
