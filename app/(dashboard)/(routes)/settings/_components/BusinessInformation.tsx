"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type KycStatus = {
  country?: string;
  cac?: string | null;
  cac_company_type?: string | null;
  cac_registered_name?: string | null;
  cac_verified_at?: string | null;
  nin_last4?: string | null;
  nin_verified_at?: string | null;
};

const registrationTypes = [
  ["BUSINESS_NAME", "Business name"],
  ["COMPANY", "Company"],
  ["INCORPORATED_TRUSTEES", "Incorporated trustees"],
  ["LIMITED_PARTNERSHIP", "Limited partnership"],
  ["LIMITED_LIABILITY_PARTNERSHIP", "Limited liability partnership"],
] as const;

export default function BusinessInformation() {
  const [storeId, setStoreId] = useState("");
  const [country, setCountry] = useState("");
  const [loading, setLoading] = useState(true);
  const [cac, setCac] = useState("");
  const [companyType, setCompanyType] = useState("");
  const [cacVerifiedAt, setCacVerifiedAt] = useState<string | null>(null);
  const [registeredName, setRegisteredName] = useState("");
  const [verifiedCac, setVerifiedCac] = useState("");
  const [verifiedCompanyType, setVerifiedCompanyType] = useState("");
  const [nin, setNin] = useState("");
  const [ninLast4, setNinLast4] = useState("");
  const [ninVerifiedAt, setNinVerifiedAt] = useState<string | null>(null);
  const [savingCac, setSavingCac] = useState(false);
  const [savingNin, setSavingNin] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const storeResponse = await fetch("/api/store", { cache: "no-store" });
        const storeResult = await storeResponse.json();
        if (!storeResponse.ok || storeResult.status !== "success" || !storeResult.data?.storeDetails?.id) {
          throw new Error(storeResult.message || "Unable to load store information");
        }
        const details = storeResult.data.storeDetails;
        const id = String(details.id);
        if (!active) return;
        setStoreId(id);
        setCountry(String(details.metadata?.v2?.country || details.metadata?.country || "").toUpperCase());

        const kycResponse = await fetch(`/api/stores/${encodeURIComponent(id)}/kyc-status`, { cache: "no-store" });
        const kycResult = await kycResponse.json();
        if (!kycResponse.ok || kycResult.status !== "success") {
          throw new Error(kycResult.message || "Unable to load verification status");
        }
        if (!active) return;
        const kyc = kycResult.data as KycStatus;
        setCountry(String(kyc.country || details.metadata?.v2?.country || details.metadata?.country || "").toUpperCase());
        setCac(kyc.cac || "");
        setVerifiedCac(kyc.cac || "");
        setCompanyType(kyc.cac_company_type || "");
        setVerifiedCompanyType(kyc.cac_company_type || "");
        setRegisteredName(kyc.cac_registered_name || "");
        setCacVerifiedAt(kyc.cac_verified_at || null);
        setNinLast4(kyc.nin_last4 || "");
        setNinVerifiedAt(kyc.nin_verified_at || null);
      } catch (error) {
        if (active) toast.error(error instanceof Error ? error.message : "Unable to load business verification");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  const currentCacVerified = Boolean(cacVerifiedAt && cac.trim().toUpperCase() === verifiedCac && companyType === verifiedCompanyType);

  async function verifyCac() {
    if (!cac.trim()) return toast.error("Enter your CAC registration number");
    if (!companyType) return toast.error("Select the CAC registration type");
    if (!storeId) return toast.error("Store not found. Refresh and try again");
    setSavingCac(true);
    const toastId = toast.loading("Verifying CAC details...");
    try {
      const response = await fetch(`/api/stores/${encodeURIComponent(storeId)}/validate-cac`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cac: cac.trim(), company_type: companyType }),
      });
      const result = await response.json();
      if (!response.ok || result.status !== "success") throw new Error(result.message || "CAC verification failed");
      setCac(result.data?.cac || cac.trim());
      setVerifiedCac(result.data?.cac || cac.trim());
      setCompanyType(result.data?.company_type || companyType);
      setVerifiedCompanyType(result.data?.company_type || companyType);
      setRegisteredName(result.data?.registered_name || "");
      setCacVerifiedAt(result.data?.verified_at || new Date().toISOString());
      toast.dismiss(toastId);
      toast.success("CAC details verified");
    } catch (error) {
      toast.dismiss(toastId);
      toast.error(error instanceof Error ? error.message : "CAC verification failed");
    } finally {
      setSavingCac(false);
    }
  }

  async function verifyNin() {
    const normalized = nin.replace(/\D/g, "");
    if (!/^\d{11}$/.test(normalized)) return toast.error("Enter an 11-digit NIN");
    if (!storeId) return toast.error("Store not found. Refresh and try again");
    setSavingNin(true);
    const toastId = toast.loading("Verifying NIN...");
    try {
      const response = await fetch(`/api/stores/${encodeURIComponent(storeId)}/verify-nin`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nin: normalized }),
      });
      const result = await response.json();
      if (!response.ok || result.status !== "success") throw new Error(result.message || "NIN verification failed");
      setNinLast4(result.data?.nin_last4 || normalized.slice(-4));
      setNinVerifiedAt(result.data?.verified_at || new Date().toISOString());
      setNin("");
      toast.dismiss(toastId);
      toast.success("NIN verified");
    } catch (error) {
      toast.dismiss(toastId);
      toast.error(error instanceof Error ? error.message : "NIN verification failed");
    } finally {
      setSavingNin(false);
    }
  }

  const statusLabel = (verified: boolean) => verified ? "Verified" : "Verification required";
  const statusClass = (verified: boolean) => verified ? "text-emerald-700" : "text-amber-700";

  return <Card id="business-kyc" className="scroll-mt-6 shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
    <CardContent className="space-y-5 p-5 sm:p-6">
      <div className="space-y-1"><h2 className="text-sm font-medium">Verify KYC</h2><p className="text-xs text-muted-foreground">Enter your business registration and identity details for verification.</p></div>
      {loading ? <div className="h-28 animate-pulse rounded-md bg-muted/50" aria-label="Loading business verification" /> : country !== "NG" ?
        <p className="rounded-md border bg-muted/20 p-4 text-sm text-muted-foreground">KYC verification is not currently available for this store&apos;s country ({country || "not set"}).</p> : <>
          <div className="grid gap-5 md:grid-cols-2">
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">CAC business registration</h3><span className={`text-xs ${statusClass(currentCacVerified)}`}>{statusLabel(currentCacVerified)}</span></div>
              <div className="space-y-2"><Label htmlFor="business-cac-number" className="text-xs">CAC / RC number</Label><Input id="business-cac-number" value={cac} onChange={event => setCac(event.target.value)} disabled={savingCac} placeholder="Enter registration number" autoComplete="off" /></div>
              <div className="space-y-2"><Label htmlFor="business-cac-type" className="text-xs">Registration type</Label><select id="business-cac-type" value={companyType} disabled={savingCac} onChange={event => setCompanyType(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select registration type</option>{registrationTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
              {currentCacVerified && registeredName && <p className="text-xs text-muted-foreground">Registered name: <span className="font-medium text-foreground">{registeredName}</span></p>}
              {cacVerifiedAt && !currentCacVerified && <p className="text-xs text-amber-700">Changed details must be verified before they count toward POS eligibility.</p>}
              <Button type="button" size="sm" onClick={verifyCac} disabled={savingCac}>{savingCac ? "Verifying..." : currentCacVerified ? "Verify updated details" : "Verify CAC"}</Button>
            </section>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Owner identity</h3><span className={`text-xs ${statusClass(Boolean(ninVerifiedAt))}`}>{statusLabel(Boolean(ninVerifiedAt))}</span></div>
              <div className="space-y-2"><Label htmlFor="business-nin" className="text-xs">National Identification Number</Label><Input id="business-nin" inputMode="numeric" autoComplete="off" maxLength={11} value={nin} onChange={event => setNin(event.target.value.replace(/\D/g, "").slice(0, 11))} disabled={savingNin} placeholder={ninVerifiedAt ? `Verified NIN ending ${ninLast4}` : "Enter 11-digit NIN"} /></div>
              {ninVerifiedAt && <p className="text-xs text-emerald-700">Verified NIN ending {ninLast4}</p>}
              <Button type="button" size="sm" variant="outline" onClick={verifyNin} disabled={savingNin || nin.length !== 11}>{savingNin ? "Verifying..." : ninVerifiedAt ? "Verify replacement NIN" : "Verify NIN"}</Button>
            </section>
          </div>
          <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Your full NIN is hidden after verification.</p>
          {currentCacVerified && ninVerifiedAt && <p className="flex items-center gap-2 text-sm font-medium text-emerald-700"><BadgeCheck className="h-4 w-4" />Business and identity checks are complete. You can request a POS terminal.</p>}
        </>}
    </CardContent>
  </Card>;
}
