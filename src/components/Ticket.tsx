import { useEffect, useState } from "react";
import type { DadosEvento, Reserva } from "@/lib/tipos";
import { configTicket } from "@/lib/tipos";
import { descreverExtra } from "@/lib/pedidos";
import { registrarImpressao } from "@/lib/store";
import { aguardarSincronizacao } from "@/lib/nuvem";
import { toast } from "sonner";

export const LINK_FESTA =
  "https://power-beaufort-1c4.notion.site/FUNCIONAMENTO-DA-FESTA-3dc7708664018002a80ce4650b9c1981?source=copy_link";

export function conteudoTicket(dados: DadosEvento, reserva: Reserva) {
  const mesas = reserva.mesaIds
    .map((id) => dados.mesas.find((m) => m.id === id)?.numero)
    .filter(Boolean)
    .join(" / ");
  return { mesas };
}

function useQrCode(texto: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    // Carregado só quando há um ticket na tela.
    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(texto, {
          margin: 1,
          width: 640,
          errorCorrectionLevel: "M",
          color: { dark: "#000000", light: "#ffffff" },
        }),
      )
      .then((d) => {
        if (vivo) setUrl(d);
      });
    return () => {
      vivo = false;
    };
  }, [texto]);
  return url;
}

export function TicketTermico({ dados, reserva }: { dados: DadosEvento; reserva: Reserva }) {
  const { mesas } = conteudoTicket(dados, reserva);
  const emissao = new Date().toLocaleString("pt-BR");
  const qr = useQrCode(LINK_FESTA);
  const t = configTicket(dados.ticket);

  const traco = `${t.robustez}px #000`;
  const peso = t.negrito ? 700 : 400;
  const linha = { borderTop: "2px dashed #000", margin: "6px 0" };

  const bloco = (
    <div
      style={{
        fontSize: `${t.tamanhoTexto}px`,
        lineHeight: t.entrelinha,
        textAlign: t.alinhamentoCorpo,
        fontWeight: peso,
      }}
    >
      <div>Responsável: {reserva.responsavel}</div>
      <div>Apartamento(s): {reserva.apartamentos.join(", ")}</div>
      <div>Pessoas: {reserva.pessoas}</div>
      {reserva.observacao ? (
        <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          Observações: {reserva.observacao}
        </div>
      ) : null}
      {(reserva.cadeirasExtras ?? []).map((extra, i) => (
        <div key={i}>
          {descreverExtra(extra)} · Quarto {extra.apartamento} · Mesa{" "}
          {dados.mesas.find((m) => m.id === extra.mesaId)?.numero ?? "—"}
        </div>
      ))}
      <div>Código: {reserva.codigo}</div>
      <div>Emissão: {emissao}</div>
      {reserva.impressoes > 0 ? <div>** REIMPRESSÃO **</div> : null}
    </div>
  );

  const blocoQr =
    t.qrPosicao === "oculto" ? null : (
      <div
        style={{ textAlign: t.qrAlinhamento, fontSize: `${t.tamanhoTexto}px`, fontWeight: peso }}
      >
        <div style={{ lineHeight: t.entrelinha }}>{t.textoQr}</div>
        {qr ? (
          <img
            src={qr}
            alt="QR Code com informações sobre o funcionamento da festa"
            style={{
              width: `${t.qrTamanhoMm}mm`,
              height: `${t.qrTamanhoMm}mm`,
              margin:
                t.qrAlinhamento === "center"
                  ? "4px auto"
                  : t.qrAlinhamento === "right"
                    ? "4px 0 4px auto"
                    : "4px auto 4px 0",
              display: "block",
              imageRendering: "pixelated",
            }}
          />
        ) : (
          <div style={{ height: `${t.qrTamanhoMm}mm` }} />
        )}
      </div>
    );

  return (
    <div
      className="ticket-80mm"
      style={{
        width: `${t.larguraMm}mm`,
        maxWidth: `${t.larguraMm}mm`,
        fontFamily: t.fonte,
        fontSize: `${t.tamanhoTexto}px`,
        fontWeight: peso,
        WebkitTextStroke: traco,
        color: "#000",
      }}
    >
      <div style={{ textAlign: t.alinhamentoCabecalho }}>
        <div style={{ fontWeight: 900, fontSize: `${t.tamanhoTitulo}px` }}>{t.tituloTopo}</div>
        <div style={{ fontSize: `${t.tamanhoTexto}px` }}>{t.subtituloTopo}</div>
        <div style={linha} />
        <div style={{ fontSize: `${t.tamanhoTitulo}px`, fontWeight: 900 }}>{dados.evento.nome}</div>
        <div style={{ fontSize: `${t.tamanhoTexto}px` }}>
          {dados.evento.data} às {dados.evento.hora}
        </div>
        <div style={linha} />
        <div style={{ fontSize: `${t.tamanhoTexto}px`, letterSpacing: "2px" }}>MESA</div>
        <div style={{ fontSize: `${t.tamanhoMesa}px`, fontWeight: 900, lineHeight: 1.05 }}>
          {mesas}
        </div>
        <div style={linha} />
      </div>
      {t.qrPosicao === "acima" ? (
        <>
          {blocoQr}
          <div style={linha} />
          {bloco}
        </>
      ) : (
        <>
          {bloco}
          {blocoQr ? <div style={linha} /> : null}
          {blocoQr}
        </>
      )}
      <div style={linha} />
      <div
        style={{
          textAlign: t.alinhamentoCabecalho,
          fontSize: `${t.tamanhoTexto}px`,
          lineHeight: t.entrelinha,
          fontWeight: peso,
        }}
      >
        {t.textoRodape}
      </div>
    </div>
  );
}

export async function imprimirTicket(eventoId: string, reservaId: string) {
  try {
    await aguardarSincronizacao();
    registrarImpressao(eventoId, reservaId);
    await aguardarSincronizacao();
    setTimeout(() => window.print(), 60);
  } catch {
    toast.error("Aguarde a confirmação do salvamento na nuvem antes de imprimir.");
  }
}
