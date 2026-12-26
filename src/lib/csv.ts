/** Baixa uma planilha CSV que abre direto no Excel em português. */
export function baixarCsv(nome: string, tabela: Array<Array<string | number>>) {
  const celula = (v: string | number) => {
    const texto = String(v);
    const seguro = /^[\s]*[=+\-@]/.test(texto) ? "'" + texto : texto;
    return '"' + seguro.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(["\ufeff" + tabela.map((l) => l.map(celula).join(";")).join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
