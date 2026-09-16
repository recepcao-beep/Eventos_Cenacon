import type { Apartamento, Elemento, Mesa } from "./tipos";

const NOMES = [
  "Ana Paula",
  "Carlos Eduardo",
  "Mariana",
  "Roberto",
  "Juliana",
  "Fernando",
  "Patricia",
  "Marcelo",
  "Beatriz",
  "Rodrigo",
  "Camila",
  "Gustavo",
  "Leticia",
  "Thiago",
  "Renata",
  "Andre",
  "Vanessa",
  "Bruno",
  "Cristiane",
  "Leonardo",
  "Simone",
  "Rafael",
  "Aline",
  "Diego",
  "Sandra",
  "Otavio",
  "Helena",
  "Vinicius",
];

const SOBRENOMES = [
  "Silva",
  "Oliveira",
  "Souza",
  "Pereira",
  "Costa",
  "Rodrigues",
  "Almeida",
  "Nascimento",
  "Carvalho",
  "Gomes",
  "Martins",
  "Araujo",
  "Ribeiro",
  "Fernandes",
  "Barbosa",
  "Rocha",
  "Dias",
  "Moreira",
  "Cardoso",
  "Teixeira",
];

/** Conjunto de validação do PRD: 68 apartamentos e 223 hóspedes. */
export function apartamentosExemplo(): Apartamento[] {
  const padrao = [3, 4, 2, 3, 4, 2, 5, 3, 2, 4];
  const tamanhos: number[] = [];
  for (let i = 0; i < 68; i++) tamanhos.push(padrao[i % padrao.length]!);
  let total = tamanhos.reduce((a, b) => a + b, 0);
  let i = 0;
  while (total > 223) {
    if (tamanhos[i % 68]! > 1) {
      tamanhos[i % 68]!--;
      total--;
    }
    i++;
  }
  while (total < 223) {
    tamanhos[i % 68]!++;
    total++;
    i++;
  }

  const andares = [1, 2, 3, 4];
  const apartamentos: Apartamento[] = [];
  for (let a = 0; a < 68; a++) {
    const andar = andares[Math.floor(a / 17)]!;
    const numero = `${andar}${String((a % 17) + 1).padStart(2, "0")}`;
    const sobrenome = SOBRENOMES[a % SOBRENOMES.length]!;
    const hospedes = Array.from({ length: tamanhos[a]! }, (_, h) => ({
      nome: `${NOMES[(a * 3 + h) % NOMES.length]} ${sobrenome}`,
      titular: h === 0,
    }));
    apartamentos.push({
      numero,
      global: `G${String(10000 + a * 7)}`,
      hospedes,
      situacao: "pendente",
    });
  }
  return apartamentos;
}

/** Texto no formato do relatório "Hóspedes na casa" do HITS, para colar/testar. */
export function textoExemploHits(): string {
  return apartamentosExemplo()
    .map(
      (apto) =>
        `Apto ${apto.numero}   Global ${apto.global}\n` +
        apto.hospedes
          .map((h) => `   ${h.nome}${h.titular ? "   (Titular)" : ""}`)
          .join("\n"),
    )
    .join("\n\n");
}

/** Passo modular do salão: cada mesa (com cadeiras) ocupa exatamente uma célula. */
const PASSO = 200;
const RAIO_MESA = 58;

function mesa(numero: number, x: number, y: number): Mesa {
  return {
    id: `mesa-${numero}`,
    numero,
    forma: "redonda",
    x,
    y,
    rot: 0,
    cadeiras: 6,
    raio: RAIO_MESA,
    bloqueada: false,
  };
}

/**
 * Mapa Oficial Village Inn — planta do salão da ceia alinhada à grade:
 * ala esquerda (mesas 01–36) separada pela parede divisória com escadas e
 * sanitários, salão principal com buffets, bar inferior direito e palco.
 */
export function mapaPadrao(): { mesas: Mesa[]; elementos: Elemento[] } {
  const mesas: Mesa[] = [];
  const L = (i: number) => 400 + i * PASSO; // colunas da ala esquerda
  const Y = (i: number) => 400 + i * PASSO; // linhas do salão

  // ---------- Ala esquerda: mesas 01 a 36 ----------
  mesas.push(mesa(1, L(2), Y(0)), mesa(2, L(3), Y(0)));
  const linhasEsq: Array<{ linha: number; inicio: number; extra?: number }> = [
    { linha: 1, inicio: 3 },
    { linha: 2, inicio: 7 },
    { linha: 3, inicio: 11, extra: 35 },
    { linha: 4, inicio: 15, extra: 36 },
    { linha: 5, inicio: 19 },
    { linha: 6, inicio: 23 },
    { linha: 7, inicio: 27 },
    { linha: 8, inicio: 31 },
  ];
  for (const l of linhasEsq) {
    for (let i = 0; i < 4; i++) mesas.push(mesa(l.inicio + i, L(i), Y(l.linha)));
    if (l.extra) mesas.push(mesa(l.extra, L(4), Y(l.linha)));
  }

  // ---------- Salão principal ----------
  const colPrin = Array.from({ length: 14 }, (_, i) => 1600 + i * PASSO);
  let numero = 37;

  // faixa superior (à direita do buffet superior)
  for (let i = 9; i < 14; i++) mesas.push(mesa(numero++, colPrin[i]!, Y(0)));
  // matriz central completa
  for (let l = 1; l <= 7; l++) {
    for (const cx of colPrin) mesas.push(mesa(numero++, cx, Y(l)));
  }
  // faixa inferior (à direita do buffet inferior)
  for (let i = 9; i < 14; i++) mesas.push(mesa(numero++, colPrin[i]!, Y(8)));

  mesas.sort((a, b) => a.numero - b.numero);

  // ---------- Elementos arquitetônicos ----------
  const el = (
    id: string,
    tipo: Elemento["tipo"],
    x: number,
    y: number,
    w: number,
    h: number,
    texto = "",
  ): Elemento => ({ id, tipo, x, y, w, h, rot: 0, texto, travado: true });

  const elementos: Elemento[] = [
    // parede divisória branca com aberturas
    el("parede-sup", "divisoria", 1200, 600, 14, 660),
    el("parede-meio", "divisoria", 1300, 1400, 14, 1000),
    el("parede-inf", "divisoria", 1200, 2100, 14, 400),
    // ala esquerda
    el("bar-sup-esq", "bar", 480, 400, 520, 240),
    el("escada-sup", "escada", 1300, 460, 130, 300),
    el("banheiros", "banheiro", 1450, 700, 260, 200),
    el("escada-inf", "escada", 1300, 2000, 130, 300),
    // salão principal
    el("buffet-sup", "buffet", 2450, 400, 1900, 230),
    el("buffet-inf", "buffet", 2350, 2000, 1700, 230),
    el("bar-inf-dir", "bar", 4700, 2000, 520, 240),
    el("palco", "palco", 4560, 1200, 560, 760),
  ];

  return { mesas, elementos };
}
