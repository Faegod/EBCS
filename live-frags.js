(() => {
  'use strict';

  function render(panel, rows, context) {
    if (!panel.firstElementChild) {
      panel.innerHTML = `<summary>Frags do dia <span></span></summary>
        <p></p>
        <table aria-label="Frags do dia">
          <thead><tr><th scope="col">Jogador</th><th scope="col">Kills</th></tr></thead>
          <tbody></tbody>
        </table>`;
    }
    const table = panel.querySelector('table');
    const top = rows?.[0];
    const tied = rows?.filter(row => row.rank === 1).length;
    const leader = tied > 1 ? tied + ' empatados' : top?.nick;
    panel.querySelector('summary span').textContent = top
      ? `${leader} · ${top.kills} ${top.kills === 1 ? 'kill' : 'kills'}`
      : rows ? 'Aguardando dados' : 'Indisponível';
    panel.querySelector('p').textContent = context;
    table.hidden = !top;
    const body = table.tBodies[0];
    body.replaceChildren();
    for (const {rank,nick,kills} of rows || []) {
      const row = body.insertRow();
      const player = document.createElement('th');
      player.scope = 'row';
      const position = document.createElement('span');
      position.textContent = rank + 'º ';
      const name = document.createElement('bdi');
      name.textContent = nick;
      player.append(position, name);
      row.append(player);
      row.insertCell().textContent = kills;
      if (rank === 1) row.className = 'first';
    }
  }

  window.LiveFrags = {render};
})();
