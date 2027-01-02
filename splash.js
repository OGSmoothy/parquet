/* Animation de démarrage : une fois par ouverture de l'app, un toucher la passe. */
{
  const s = document.getElementById('splash'), end = () => s.remove();
  let seen = false; try { seen = sessionStorage.getItem('parquet.splash'); sessionStorage.setItem('parquet.splash', '1'); } catch { }
  if (seen) end(); else {
    s.addEventListener('animationend', e => { if (e.target === s) end(); });
    s.addEventListener('pointerdown', () => { s.classList.add('skip'); setTimeout(end, 220); });
    setTimeout(end, 4000);
  }
}
