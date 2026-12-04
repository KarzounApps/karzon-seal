import type { AllowedTtlSeconds } from '../lib/config';
import type { ApiErrorCode } from '../lib/api';

export type Locale = 'en' | 'ar';

export interface Translations {
  meta: {
    appName: string;
    brandPrimary: string;
    brandBadge: string;
    appByline: string;
    pageTitleCreate: string;
    pageTitleReveal: string;
    pageTitlePrivacy: string;
  };
  nav: {
    skipToContent: string;
    homeAriaLabel: string;
    privacyLink: string;
    githubLink: string;
    switchToLight: string;
    switchToDark: string;
    languageToggleLabel: string;
    languageToggleText: string;
  };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
  };
  create: {
    secretLabel: string;
    secretPlaceholder: string;
    secretHint: (limit: string) => string;
    importFileButton: string;
    importFileHint: string;
    dropOverlayText: string;
    removeFileLabel: string;
    fileErrors: {
      FILE_EMPTY: string;
      FILE_TOO_LARGE: (limit: string) => string;
      FILE_BINARY: string;
    };
    byteCounter: (used: string, limit: string) => string;
    limitExceeded: (limit: string) => string;
    expirationLabel: string;
    ttlOptions: Record<AllowedTtlSeconds, string>;
    submitButton: string;
    submittingButton: string;
    defaultNote: string;
  };
  result: {
    badge: string;
    title: string;
    subtitle: string;
    linkLabel: string;
    copyLinkButton: string;
    copiedLinkButton: string;
    expiresLabel: string;
    multiUseNotice: string;
    createAnotherButton: string;
  };
  reveal: {
    lockedBadge: string;
    lockedTitle: string;
    lockedDescription: string;
    revealButton: string;
    revealingButton: string;
    noAutoDecryptHint: string;
    revealedBadge: string;
    revealedTitle: string;
    secretLabel: string;
    copySecretButton: string;
    copiedSecretButton: string;
    downloadFileButton: string;
    downloadNotice: string;
    maskSecretButton: string;
    showSecretButton: string;
    expiresAtLabel: string;
    clearAndNewButton: string;
    expiredTitle: string;
    expiredDescription: string;
    invalidTitle: string;
    invalidDescription: string;
    createNewButton: string;
  };
  howItWorks: {
    title: string;
    steps: [
      { title: string; description: string },
      { title: string; description: string },
      { title: string; description: string },
    ];
    privacyCta: string;
  };
  privacy: {
    backToApp: string;
    badge: string;
    title: string;
    subtitle: string;
    sections: {
      statelessTitle: string;
      statelessBody: string;
      howTokensWorkTitle: string;
      howTokensWorkBody: string;
      importantLimitsTitle: string;
      importantLimitsItems: string[];
      bestPracticesTitle: string;
      bestPracticesItems: string[];
    };
  };
  errors: Record<ApiErrorCode, string>;
  footer: {
    tagline: string;
    openSource: string;
    privacy: string;
    github: string;
    product: string;
  };
}
