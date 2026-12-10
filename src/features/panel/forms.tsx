"use client";

import { useActionState } from "react";
import { confirmPayment, createBranch, saveShipment } from "./actions";
import type { PanelResult, Payment, Shipment } from "./types";

export function Feedback({ state }: { state: PanelResult }) {
  if (state.error) return <p className="notice error" role="alert">{state.error}</p>;
  if (state.success) return <p className="notice" role="status">{state.success}</p>;
  return null;
}

export function PaymentForm({ branch, payment }: { branch: string; payment: Payment }) {
  const [state, action, pending] = useActionState(confirmPayment.bind(null, branch, payment.id), {});
  return (
    <form className="panel-form" action={action}>
      <h3>تأكيد استلام الدفعة</h3>
      <p className="muted">أدخل المبلغ والعملة اللي استلمتهم فعليًا.</p>
      {payment.transfer_reference && (
        <label>رقم الحوالة<input name="transfer_reference" dir="ltr" maxLength={100} defaultValue={payment.transfer_reference} required /></label>
      )}
      <div className="panel-form-row">
        <label>المبلغ المستلم<input name="amount" inputMode="decimal" dir="ltr" pattern={"[0-9]{1,12}(\\.[0-9]{1,4})?"} required /></label>
        <label>العملة المستلمة<select name="currency_code" defaultValue="" required>
          <option value="" disabled>اختر العملة</option>
          {Array.from(new Set(["USD", "SYP", payment.required_currency ?? payment.currency_code])).map((currency) => <option key={currency}>{currency}</option>)}
        </select></label>
      </div>
      <label className="panel-confirm"><input type="checkbox" name="confirm" value="yes" required /> أؤكد إن المبلغ والعملة من سجل التحصيل الفعلي</label>
      <Feedback state={state} />
      <button className="button primary" disabled={pending}>{pending ? "عم يتم التحقق…" : "تأكيد الدفع"}</button>
    </form>
  );
}

const shipmentOptions: Record<string, string[]> = {
  unstarted: ["ready"], ready: ["ready", "shipped"], shipped: ["shipped", "out_for_delivery", "delivered"],
  out_for_delivery: ["out_for_delivery", "delivered"],
};

const shipmentLabels: Record<string, string> = {
  ready: "جاهز للشحن", shipped: "تم الشحن", out_for_delivery: "خرج للتسليم", delivered: "تم التسليم",
};

export function ShipmentForm({ branch, id, status, shipment }: { branch: string; id: number; status: string; shipment?: Shipment | null }) {
  const [state, action, pending] = useActionState(saveShipment.bind(null, branch, id), {});
  const options = shipmentOptions[status];
  if (!options) return null;
  return (
    <form className="panel-form" action={action}>
      <h3>تحديث الشحن</h3>
      <label>حالة الشحنة<select name="status" defaultValue={options[0]}>
        {options.map((option) => <option key={option} value={option}>{shipmentLabels[option]}</option>)}
      </select></label>
      <div className="panel-form-row">
        <label>شركة الشحن<input name="carrier" defaultValue={shipment?.carrier ?? ""} maxLength={100} /></label>
        <label>رقم التتبع<input name="tracking_number" dir="ltr" defaultValue={shipment?.tracking_number ?? ""} maxLength={100} /></label>
      </div>
      <label>موعد التسليم المتوقع<input name="estimated_delivery_date" type="date" defaultValue={shipment?.estimated_delivery_date?.slice(0, 10)} /></label>
      <Feedback state={state} />
      <button className="button primary" disabled={pending}>{pending ? "عم يتم الحفظ…" : "حفظ حالة الشحن"}</button>
    </form>
  );
}

export function BranchForm() {
  const [state, action, pending] = useActionState(createBranch, {});
  return (
    <form className="panel-form" action={action}>
      <h3>إضافة فرع</h3>
      <div className="panel-form-row">
        <label>اسم الفرع<input name="name" maxLength={255} required /></label>
        <label>معرّف الفرع بالإنجليزي<input name="slug" dir="ltr" placeholder="west-branch" pattern={"[a-z0-9]+(\\-[a-z0-9]+)*"} maxLength={64} required /></label>
      </div>
      <Feedback state={state} />
      <button className="button primary" disabled={pending}>{pending ? "عم يتم الحفظ…" : "إضافة الفرع"}</button>
    </form>
  );
}
