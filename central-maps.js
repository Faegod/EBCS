(() => {
  // Active Duty Map Pool do CS2. A ordem também determina o resultado de cada semente.
  const photos = new Map([
    ['Ancient', 'assets/maps/ancient.webp'],
    ['Anubis', 'assets/maps/anubis.webp'],
    ['Cache', 'assets/maps/cache.webp'],
    ['Dust II', 'assets/maps/dust2.webp'],
    ['Inferno', 'assets/maps/inferno.webp'],
    ['Mirage', 'assets/maps/mirage.webp'],
    ['Nuke', 'assets/maps/nuke.webp']
  ]);

  function art(name) {
    const file = photos.get(name);
    return file ? `<img class="map-art" src="${file}" alt="">` : '';
  }

  // Método do círculo. O primeiro time é fixo e os demais rodam a cada mapa.
  function rounds(count) {
    if (count !== 4 && count !== 6) throw new RangeError('O mix precisa de 4 ou 6 times.');
    const order = Array.from({length: count}, (_, i) => i);
    return Array.from({length: count - 1}, () => {
      const pairs = order.slice(0, count / 2).map((id, i) => [id, order[count - 1 - i]]);
      order.splice(1, 0, order.pop());
      return pairs;
    });
  }

  const pool = [...photos.keys()];
  if (typeof module !== 'undefined' && module.exports) module.exports = {rounds, pool};
  if (typeof window !== 'undefined') window.mixMaps = {pool, art, rounds};
})();
