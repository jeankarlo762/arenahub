(function () {
  const brl = (v) => {
    const s = Math.abs(v).toFixed(2).split('.');
    return (v < 0 ? '-' : '') + 'R$ ' + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1];
  };
  const hm = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + (h % 1 ? '30' : '00');
  const courts = [
    { id: 'bt1', name: 'Beach Tennis 1', sport: 'Beach Tennis', price: 120, photo: 'grupomk/public/sport/beach-tennis.jpg', week: 78, active: true },
    { id: 'bt2', name: 'Beach Tennis 2', sport: 'Beach Tennis', price: 120, photo: 'grupomk/public/sport/beach-tennis.jpg', week: 71, active: true },
    { id: 'vp1', name: 'Vôlei de Praia 1', sport: 'Vôlei de Praia', price: 110, photo: 'grupomk/public/sport/volei-de-areia.jpg', week: 64, active: true },
    { id: 'fv1', name: 'Futevôlei 1', sport: 'Futevôlei', price: 130, photo: 'grupomk/public/sport/futevolei.jpg', week: 82, active: true },
  ];
  const raw = [
    ['bt1', 7, 1, 'Marcos Vieira', 'M'], ['bt1', 8, 1, 'Ana Paula Reis', 'O'], ['bt1', 10, 1, 'Pedro Henrique', 'B'], ['bt1', 12, 1, 'Juliana Ribeiro', 'O'],
    ['bt1', 14, 2, 'Diego Pereira', 'B'], ['bt1', 17, 1, 'Larissa Mendes', 'O'], ['bt1', 18, 1, 'Bruno Carvalho', 'M'], ['bt1', 19, 1, 'Grupo Quinta', 'M'],
    ['bt1', 20, 1, 'Vanessa Correia', 'O'], ['bt1', 21, 1, 'Rodrigo Alves', 'B'],
    ['bt2', 7, 1, 'Fernanda Lopes', 'M'], ['bt2', 11, 1, 'Beatriz Lima', 'O'], ['bt2', 13, 1, 'Thiago Martins', 'B'], ['bt2', 15, 1, 'Camila Rocha', 'O'],
    ['bt2', 18, 1, 'Lucas Almeida', 'B'], ['bt2', 19, 2, 'Turma do Beach', 'M'], ['bt2', 21, 1, 'Priscila Nunes', 'O'],
    ['vp1', 8, 2, 'Escolinha Vôlei Kids', 'M'], ['vp1', 13, 1, 'Fernanda Nascimento', 'O'], ['vp1', 14.5, 1, 'Gustavo Lima', 'O'], ['vp1', 17, 1, 'Rafaela Dias', 'B'],
    ['vp1', 18, 1, 'Henrique Souza', 'O'], ['vp1', 19, 1, 'Vôlei Master', 'M'], ['vp1', 20, 2, 'Liga Amadora', 'M'],
    ['fv1', 7, 1, 'Gabriel Souza', 'M'], ['fv1', 9, 1, 'Matheus Rocha', 'B'], ['fv1', 13, 1, 'Rafael Costa', 'B'], ['fv1', 16, 1, 'Leandro Silva', 'O'],
    ['fv1', 17, 2, 'Futevôlei dos Amigos', 'M'], ['fv1', 19, 1, 'Caio Ferreira', 'O'], ['fv1', 20, 1, 'André Moura', 'B'], ['fv1', 21, 1, 'Diego Pereira', 'O'],
  ];
  const NOW = 14 + 52 / 60;
  const unpaid = { 'Rafael Costa': 1, 'Thiago Martins': 1 };
  const bookings = raw.map(([court, start, dur, name, src], i) => {
    const c = courts.find((x) => x.id === court);
    const end = start + dur;
    const status = end <= NOW ? (name === 'Fernanda Lopes' ? 'NO_SHOW' : 'COMPLETED') : start <= NOW ? 'LIVE' : 'CONFIRMED';
    const paid = src === 'M' ? true : status === 'COMPLETED' ? !unpaid[name] : false;
    return { id: 'b' + i, court, courtName: c.name, start, dur, end, name, src, status, paid, price: src === 'M' ? 0 : c.price * dur,
      time: hm(start) + '–' + hm(end), phone: '(48) 9' + (8100 + i * 37) + '-' + (2000 + i * 113) };
  });
  const clients = [
    ['Diego Pereira', '(48) 99812-4410', 'mar/2025', 46, 6240, 'Hoje', ['Bar', 'Frequente'], 1, 'Beach Tennis 1'],
    ['Juliana Ribeiro', '(48) 99633-1029', 'jan/2026', 18, 2110, 'Hoje', ['Online'], 0, 'Beach Tennis 1'],
    ['Gabriel Souza', '(48) 98845-7731', 'ago/2024', 72, 8650, 'Hoje', ['Mensalista', 'Atraso'], 2, 'Futevôlei 1'],
    ['Camila Rocha', '(48) 99120-5584', 'mai/2026', 9, 1180, 'Hoje', ['Online'], 0, 'Beach Tennis 2'],
    ['Thiago Martins', '(48) 99971-2203', 'nov/2025', 22, 3020, 'Hoje', ['Bar'], 3, 'Beach Tennis 2'],
    ['Fernanda Nascimento', '(48) 98402-6618', 'fev/2026', 14, 1590, 'Hoje', ['Online'], 0, 'Vôlei de Praia 1'],
    ['Lucas Almeida', '(48) 99254-8890', 'set/2025', 31, 4310, '10/10/2026', ['Frequente'], 1, 'Beach Tennis 2'],
    ['Larissa Mendes', '(48) 99788-0142', 'jul/2026', 5, 640, '02/10/2026', ['Nova'], 0, 'Beach Tennis 1'],
    ['Rodrigo Alves', '(48) 98113-3497', 'abr/2025', 27, 3560, '08/09/2026', ['Inativo 30d+'], 4, 'Beach Tennis 1'],
    ['Priscila Nunes', '(48) 99506-2271', 'jun/2026', 7, 890, '29/08/2026', ['Inativo 30d+'], 0, 'Beach Tennis 2'],
  ].map(([name, phone, since, visits, spent, last, tags, noShow, fav], i) => ({ id: 'c' + i, name, phone, since, visits, spent: brl(spent), spentN: spent, last, tags, noShow, fav,
    initials: name.split(' ').map((p) => p[0]).slice(0, 2).join('') }));
  const M = ['mai', 'jun', 'jul', 'ago', 'set', 'out'];
  const rentals = [
    ['Gabriel Souza', 'Futevôlei 1', 'Seg, Qua e Sex · 07:00–08:00', 'Trimestral', 480, 7, 'atraso', 'ppppp a'],
    ['Turma do Beach', 'Beach Tennis 2', 'Ter e Qui · 19:00–21:00', 'Mensal', 960, 10, 'atraso', 'pppppa'],
    ['Grupo Quinta', 'Beach Tennis 1', 'Qui · 19:00–20:00', 'Semestral', 420, 15, 'vence', 'pppppv'],
    ['Escolinha Vôlei Kids', 'Vôlei de Praia 1', 'Seg a Sex · 08:00–10:00', 'Anual', 2400, 5, 'ok', 'pppppp'],
    ['Liga Amadora', 'Vôlei de Praia 1', 'Qua · 20:00–22:00', 'Mensal', 840, 5, 'ok', 'ppppp p'],
    ['Futevôlei dos Amigos', 'Futevôlei 1', 'Qua e Sáb · 17:00–19:00', 'Mensal', 1120, 20, 'vence', 'pppppv'],
    ['Marcos Vieira', 'Beach Tennis 1', 'Seg e Qua · 07:00–08:00', 'Mensal', 420, 1, 'ok', 'npppp p'],
    ['Vôlei Master', 'Vôlei de Praia 1', 'Qua · 19:00–20:00', 'Trimestral', 400, 12, 'ok', 'pppppp'],
  ].map(([name, court, sched, plan, value, day, status, months], i) => ({ id: 'r' + i, name, court, sched, plan, value: brl(value), valueN: value,
    day: 'Dia ' + day, status, months: months.replace(/ /g, '').split('').map((s, k) => ({ m: M[k], s })) }));
  const products = [
    ['Água mineral 500ml', 'Bebidas', 5], ['Coca-Cola lata', 'Bebidas', 7], ['Água de coco', 'Bebidas', 9], ['Gatorade', 'Bebidas', 10],
    ['Heineken long neck', 'Cervejas', 12], ['Original 600ml', 'Cervejas', 16], ['Chopp 400ml', 'Cervejas', 14],
    ['Açaí 300ml', 'Lanches', 18], ['Pastel de queijo', 'Lanches', 12], ['Porção de batata', 'Lanches', 32],
    ['Bola de beach tennis', 'Loja', 45], ['Aluguel de raquete', 'Loja', 20],
  ].map(([name, cat, price], i) => ({ id: 'p' + i, name, cat, price, priceL: brl(price) }));
  const orders = [
    { id: 'o17', number: 17, name: 'Diego Pereira', where: 'Beach Tennis 1', opened: '12:42', items: { p4: 3, p9: 1, p0: 2 } },
    { id: 'o14', number: 14, name: 'Thiago Martins', where: 'Beach Tennis 2', opened: '13:05', items: { p1: 2, p8: 1, p6: 1 } },
    { id: 'o19', number: 19, name: 'Mesa 3', where: 'Deck', opened: '14:10', items: { p5: 2, p9: 1 } },
    { id: 'o20', number: 20, name: 'Ana Paula Reis', where: 'Balcão', opened: '14:38', items: { p7: 1, p2: 1 } },
  ];
  const tournaments = [
    { id: 't1', name: 'Open de Beach Tennis Primavera', sport: 'Beach Tennis', type: 'Duplas', dates: '18 e 19/10/2026', status: 'IN_PROGRESS', teams: 8, max: 8, prize: 'R$ 3.000,00 em prêmios', courts: 'Beach Tennis 1 e 2' },
    { id: 't2', name: 'Rei da Praia — Futevôlei', sport: 'Futevôlei', type: 'Duplas', dates: '08/11/2026', status: 'OPEN', teams: 9, max: 12, prize: 'Troféu + kit', courts: 'Futevôlei 1' },
    { id: 't3', name: 'Copa Vôlei 4x4', sport: 'Vôlei de Praia', type: 'Times', dates: '20/09/2026', status: 'FINISHED', teams: 6, max: 6, prize: 'R$ 1.200,00', courts: 'Vôlei de Praia 1', champion: 'Areia Fina' },
  ];
  const bracket = [
    { round: 'Quartas', matches: [
      ['Diego / Thiago', 6, 'Lucas / Bruno', 3], ['Ana / Juliana', 6, 'Camila / Bia', 4], ['Rafa / Caio', 2, 'Pedro / Rodrigo', 6], ['Larissa / Pri', 6, 'Vanessa / Fê', 5]] },
    { round: 'Semifinal', matches: [['Diego / Thiago', 6, 'Ana / Juliana', 4], ['Pedro / Rodrigo', null, 'Larissa / Pri', null]] },
    { round: 'Final', matches: [['Diego / Thiago', null, 'A definir', null]] },
  ];
  const finance = {
    Semana: { inn: 5980, out: 2310, recv: 610, q: 3720, b: 1260, m: 1000, delta: '+9%', days: [62, 70, 55, 80, 92, 100, 74] },
    'Mês': { inn: 21450, out: 9860, recv: 1870, q: 13280, b: 4170, m: 4000, delta: '+12%', days: [40, 52, 48, 61, 70, 88, 76, 45, 58, 54, 66, 72, 94, 81] },
    Trimestre: { inn: 61230, out: 29140, recv: 2450, q: 37900, b: 11330, m: 12000, delta: '+7%', days: [58, 62, 66, 71, 64, 75, 80, 77, 83, 86, 90, 88, 95, 100] },
  };
  const expenses = [['Aluguel do terreno', 'Dia 05', 4500], ['Folha de pagamento', 'Dia 05', 3200], ['Energia elétrica', 'Dia 12', 980], ['Contador', 'Dia 10', 600], ['Manutenção de areia', 'Dia 20', 400], ['Internet', 'Dia 15', 180]]
    .map(([n, d, v]) => ({ n, d, v: brl(v) }));
  const methods = [['PIX', 58, '0,00%'], ['Cartão de crédito', 18, '3,49%'], ['Cartão de débito', 14, '1,39%'], ['Dinheiro', 10, '0,00%']].map(([n, p, fee]) => ({ n, p, w: p + '%', fee }));
  window.ARENA_DATA = { brl, hm, NOW, arena: { name: 'Arena Beira-Mar', city: 'Florianópolis · SC', hours: '07:00–23:00' }, courts, bookings, clients, rentals, products, orders, tournaments, bracket, finance, expenses, methods };
})();
