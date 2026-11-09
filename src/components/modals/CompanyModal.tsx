"use client";

import React, { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Segmented, StageDot } from "@/components/ui/bits";
import { Checkbox, Field, FormSection } from "@/components/modals/Field";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { Company, Priority } from "@/types";
import { PRIORITIES, SOURCES, STAGES, getStage } from "@/lib/meta";
import { todayISODate } from "@/lib/format";

export function CompanyModal() {
  const { companyEditor, closeCompanyEditor } = useUI();

  return (
    <Dialog open={companyEditor.open} onOpenChange={(open) => !open && closeCompanyEditor()}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        <CompanyForm
          key={companyEditor.nonce}
          company={companyEditor.company}
          initialStatus={companyEditor.status}
          onDone={closeCompanyEditor}
        />
      </DialogContent>
    </Dialog>
  );
}

function CompanyForm({
  company,
  initialStatus,
  onDone,
}: {
  company: Company | null;
  initialStatus?: string;
  onDone: () => void;
}) {
  const { addCompany, updateCompany, moveCompany } = useBoard();

  const [name, setName] = useState(company?.name ?? "");
  const [website, setWebsite] = useState(company?.website ?? "");
  const [revenue, setRevenue] = useState(company ? String(company.revenue ?? 0) : "");
  const [contactPerson, setContactPerson] = useState(company?.contactPerson ?? "");
  const [email, setEmail] = useState(company?.email ?? "");
  const [phone, setPhone] = useState(company?.phone ?? "");
  const [address, setAddress] = useState(company?.address ?? "");
  const [status, setStatus] = useState(company?.status ?? initialStatus ?? "lead");
  const [priority, setPriority] = useState<Priority>(company?.priority ?? "Medium");
  const [source, setSource] = useState(company?.source ?? "");
  const [isContacted, setIsContacted] = useState(company ? company.isContacted ?? true : false);
  const [lastContact, setLastContact] = useState(company?.lastContact || todayISODate());
  const [notes, setNotes] = useState(company?.notes ?? "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const fields = {
      name: name.trim(),
      website: website.trim(),
      revenue: Number(String(revenue).replace(/\s/g, "")) || 0,
      contactPerson: contactPerson.trim() || undefined,
      email: email.trim(),
      phone: phone.trim(),
      address: address.trim(),
      priority,
      source: source.trim() || undefined,
      isContacted,
      lastContact: isContacted ? lastContact : "",
      notes,
    };

    if (company) {
      updateCompany(company.id, fields);
      if (status !== company.status) moveCompany(company.id, status);
    } else {
      addCompany(fields, status);
    }
    onDone();
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader className="px-5 pt-5 pb-4">
        <DialogTitle>{company ? "Upravit klienta" : "Nový klient"}</DialogTitle>
        <DialogDescription>
          {company ? "Změny se uloží hned po potvrzení." : "Stačí název — zbytek můžeš doplnit později."}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-6 px-5 pb-5">
        <FormSection>
          <Field label="Název firmy" htmlFor="name" required>
            <Input id="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} required placeholder="Např. Kavárna U Mostu" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Web" htmlFor="website">
              <Input id="website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="firma.cz" />
            </Field>
            <Field label="Hodnota zakázky (Kč)" htmlFor="revenue">
              <Input
                id="revenue"
                inputMode="numeric"
                value={revenue}
                onChange={(e) => setRevenue(e.target.value.replace(/[^\d\s]/g, ""))}
                placeholder="45 000"
                className="tabular"
              />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Kontakt">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kontaktní osoba" htmlFor="contactPerson">
              <Input id="contactPerson" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Jan Novák" />
            </Field>
            <Field label="E-mail" htmlFor="email">
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="info@firma.cz" />
            </Field>
            <Field label="Telefon" htmlFor="phone">
              <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+420 …" />
            </Field>
            <Field label="Adresa" htmlFor="address">
              <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Ulice, město" />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Obchod">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fáze">
              <Select value={status} onValueChange={(v) => setStatus(v || "lead")}>
                <SelectTrigger className="w-full">
                  <SelectValue>
                    <StageDot stage={status} />
                    {getStage(status).label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      <StageDot stage={s.id} />
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Priorita">
              <Segmented
                value={priority}
                onChange={setPriority}
                className="w-full [&>button]:flex-1 [&>button]:justify-center"
                options={PRIORITIES.map((p) => ({ value: p.id, label: p.label }))}
              />
            </Field>
            <Field label="Zdroj" htmlFor="source" hint="Odkud klient přišel — kvůli statistice.">
              <Input id="source" list="source-options" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Doporučení" />
              <datalist id="source-options">
                {SOURCES.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
            <Field
              label="Poslední kontakt"
              htmlFor="lastContact"
              aside={<Checkbox id="notContacted" checked={!isContacted} onChange={(v) => setIsContacted(!v)} label="Zatím ne" />}
            >
              <Input
                id="lastContact"
                type="date"
                value={lastContact}
                onChange={(e) => setLastContact(e.target.value)}
                disabled={!isContacted}
              />
            </Field>
          </div>
        </FormSection>

        <Field label="Poznámky" htmlFor="notes">
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-24"
            placeholder="Co klient chce, rozpočet, termíny…"
          />
        </Field>
      </div>

      <DialogFooter className="mx-0 mb-0">
        <Button type="button" variant="ghost" onClick={onDone}>
          Zrušit
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          {company ? "Uložit změny" : "Přidat klienta"}
        </Button>
      </DialogFooter>
    </form>
  );
}
