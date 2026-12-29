// Se ejecuta antes de pintar, para que no se vea un fogonazo del otro tema.
(() => {
  const oscuroSistema = matchMedia('(prefers-color-scheme: dark)');
  const leer = () => {
    try {
      return localStorage.getItem('flexiones:tema') ?? 'sistema';
    } catch {
      return 'sistema';
    }
  };
  const aplicar = () => {
    const tema = leer();
    const oscuro = tema === 'oscuro' || (tema === 'sistema' && oscuroSistema.matches);
    document.documentElement.classList.toggle('dark', oscuro);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', oscuro ? '#0c0d0d' : '#fafafa');
  };
  oscuroSistema.addEventListener('change', aplicar);
  window.addEventListener('flexiones:tema', aplicar);
  aplicar();
})();
