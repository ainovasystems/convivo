import { ContractFeeActions } from "@/components/billing/contract-fee-box";
import { SaveCardButton } from "@/components/billing/save-card-button";
import { FEE_STATUS_LABELS, formatPrice, type ContractFee } from "@/lib/billing/queries";

export function ContractFeeCard({
  contractId,
  data,
  isLandlord,
  contractStatus,
  today,
}: {
  contractId: string;
  data: ContractFee;
  isLandlord: boolean;
  contractStatus: string;
  today: string;
}) {
  const { fee, preview, card } = data;
  if (!isLandlord) {
    return fee?.no_entry_reported_at && !fee.no_entry_confirmed_at ? (
      <div className="rounded-3xl border border-border p-5 print:hidden">
        <ContractFeeActions contractId={contractId} askNoEntry />
      </div>
    ) : null;
  }
  if (contractStatus === "cancelled") return null;
  const amount = fee?.amount_cents ?? preview?.amount_cents;
  const status = fee?.status ?? preview?.status;
  if (amount === undefined || !status) return null;
  const pilot = status === "pilot";
  const needsCard = contractStatus === "draft" && (status === "pending" || status === "review");
  const inWindow = Boolean(fee?.charge_on) && today >= fee!.charge_on! && today <= addDays(fee!.charge_on!, 7);

  return (
    <div data-testid="contract-fee" className="space-y-2 rounded-3xl border border-border bg-surface p-5 text-sm print:hidden">
      <p className="font-bold">Tarifa de Hommie</p>
      {pilot ? (
        <p>
          <s>{formatPrice(amount)}</s> Gratis durante las pruebas.
        </p>
      ) : (
        <p>
          {formatPrice(amount)} · {contractStatus === "draft" && status === "pending" ? "Se cobra el día de entrada, no antes." : FEE_STATUS_LABELS[status] ?? status}
        </p>
      )}
      <p className="text-muted">A la otra parte no le cuesta nada.</p>
      {needsCard ? (
        <>
          <p>{card ? `Tarjeta terminada en ${card.last4}.` : "Guarda una tarjeta para poder enviar el contrato. Guarda antes el borrador."}</p>
          <SaveCardButton back={`/contratos/${contractId}`} hasCard={Boolean(card)} />
        </>
      ) : null}
      <ContractFeeActions
        contractId={contractId}
        canWithdraw={contractStatus === "sent" && ["pending", "review"].includes(status)}
        askPilot={pilot && Boolean(fee) && fee!.would_pay === null}
        canReportNoEntry={contractStatus === "signed" && inWindow && !fee?.no_entry_reported_at && ["pending", "paid", "failed", "review"].includes(status)}
      />
    </div>
  );
}

function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
