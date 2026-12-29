/**
 * G0514: Crucible Interferometer — Bootstrap Entry Point
 * Initializes the modular engine once the DOM is ready and catches fatal startup errors cleanly.
 */
(function (namespace) {
  'use strict';

  function showFatalError(message) {
    const banner = document.getElementById('error-banner');
    const text = document.getElementById('error-message');
    if (banner && text) {
      text.textContent = message;
      banner.hidden = false;
    }
    console.error('[G0514 Startup Error]', message);
  }

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas || !canvas.getContext) {
      showFatalError('HTML5 Canvas 2D is unavailable in this browser.');
      return;
    }

    try {
      const engine = namespace.modules.EngineModule.createEngine({ canvas });
      namespace.instance = engine;
      engine.start();
    } catch (error) {
      showFatalError(error && error.message ? error.message : String(error));
    }
  }

  window.addEventListener('error', (event) => {
    showFatalError(event.message || 'Unexpected runtime error.');
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window.CrucibleGame);
