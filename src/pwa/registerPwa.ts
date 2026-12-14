export function initPwaServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  if (!import.meta.env.PROD) {
    return;
  }

  void import('virtual:pwa-register')
    .then(({ registerSW }) => {
      registerSW({
        immediate: true,
        onRegisteredSW(_swScriptUrl, registration) {
          if (registration) {
            void registration.update().catch(() => undefined);
          }
        },
        onRegisterError() {
          // Ignore registration errors in restricted or test contexts
        },
      });
    })
    .catch(() => {
      // virtual:pwa-register is generated during Vite PWA production builds
    });
}
