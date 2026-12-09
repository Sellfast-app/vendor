"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Archive, Box, Camera, Check, ImagePlus, Loader2, PackagePlus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import ProductMarkupPreview from "@/components/product-markup-preview";
import { getCurrencySymbol } from "@/lib/v2-currency";

type ProductKind = "regular" | "variants" | "bundle";
type RetailProduct = {
  id: string;
  productName: string;
  sku: string;
  stock: number;
  sales: number;
  thumbnail: string | string[];
  productType?: string;
};
type RetailProductVariant = {
  id: string;
  size: string | number;
  color: string;
  price: number;
  quantity: number;
  image?: string;
};
type CreatedRetailProduct = {
  id: string;
  sku: string;
  productName: string;
  description: string;
  stock: number;
  remanent: number;
  sales: number;
  status: string;
  createdAt: string;
  thumbnail: string;
  variants: RetailProductVariant[];
  weight: number;
  productType?: string;
};
type VariantDraft = {
  id: string;
  name: string;
  size: string;
  color: string;
  sku: string;
  price: string;
  quantity: string;
  image: File | null;
};
type BundleEntry = { productId: string; quantity: string };
type StoreBranchOption = { id: string; name: string; city: string; region: string };

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddProduct: (product: CreatedRetailProduct) => void;
  availableProducts?: RetailProduct[];
  currency?: string;
}

const PRODUCT_TYPES: { id: ProductKind; title: string; description: string; icon: typeof Archive }[] = [
  { id: "regular", title: "Regular product", description: "A product without variations.", icon: Archive },
  { id: "variants", title: "Product with variants", description: "Different sizes, colours, or options.", icon: Box },
  { id: "bundle", title: "Product bundle", description: "A group of products sold together.", icon: PackagePlus },
];

const UNIT_OPTIONS = ["pc", "pair", "set", "pack", "box", "kg", "g", "litre", "ml"];
const ALLOWED_PRODUCT_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);
const PRODUCT_IMAGE_TARGET_BYTES = 900 * 1024;
const statusFromApi: Record<string, string> = {
  ready: "Ready Stock",
  "made-to-order": "Made-to-order",
  "out-of-stock": "Out of Stock",
};
const wait = (duration: number) => new Promise(resolve => setTimeout(resolve, duration));

async function findRecentlyCreatedProduct({
  name,
  type,
  startedAt,
  existingIds,
}: {
  name: string;
  type: string;
  startedAt: number;
  existingIds: Set<string>;
}) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      const params = new URLSearchParams({ page: "1", pageSize: "100", search: name, _t: String(Date.now()) });
      const response = await fetch(`/api/products?${params}`, { cache: "no-store" });
      if (response.ok) {
        const result = await response.json() as { status?: string; data?: { items?: Record<string, unknown>[] } };
        const items = result.status === "success" && Array.isArray(result.data?.items) ? result.data.items : [];
        const product = items.find(item => {
          const id = String(item.id || "");
          const createdAt = Date.parse(String(item.created_at || ""));
          const isRecent = !Number.isFinite(createdAt) || createdAt >= startedAt - 5 * 60 * 1000;
          return id && !existingIds.has(id) &&
            String(item.product_name || "").trim().toLowerCase() === name.trim().toLowerCase() &&
            String(item.product_type || "").toLowerCase() === type && isRecent;
        });
        if (product) return product;
      }
    } catch {
      // A transient list failure should not turn an ambiguous create into a duplicate retry.
    }
    if (attempt < 11) await wait(2500);
  }
  return null;
}

const newVariant = (): VariantDraft => ({
  id: crypto.randomUUID(), name: "", size: "", color: "", sku: "", price: "", quantity: "", image: null,
});

async function optimizeProductImage(file: File): Promise<File> {
  if (file.size <= PRODUCT_IMAGE_TARGET_BYTES || file.type === "image/gif") return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let bestBlob: Blob | null = null;
    for (const quality of [0.82, 0.72, 0.62]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && (!bestBlob || blob.size < bestBlob.size)) bestBlob = blob;
      if (blob && blob.size <= PRODUCT_IMAGE_TARGET_BYTES) break;
    }
    if (!bestBlob || bestBlob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "product-image";
    return new File([bestBlob], `${baseName}.webp`, { type: "image/webp", lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}

export default function AddProductModal({ isOpen, onClose, onAddProduct, availableProducts = [], currency = "NGN" }: AddProductModalProps) {
  const currencySymbol = getCurrencySymbol(currency);
  const [kind, setKind] = useState<ProductKind>("regular");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState("all");
  const [branches, setBranches] = useState<StoreBranchOption[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [collection, setCollection] = useState("");
  const [sizeChartEnabled, setSizeChartEnabled] = useState(false);
  const [sizeChartUrl, setSizeChartUrl] = useState("");
  const [price, setPrice] = useState("");
  const [discountMode, setDiscountMode] = useState("none");
  const [discountValue, setDiscountValue] = useState("");
  const [stock, setStock] = useState("");
  const [status, setStatus] = useState("ready");
  const [unit, setUnit] = useState("pc");
  const [barcode, setBarcode] = useState("");
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [barcodeScannerError, setBarcodeScannerError] = useState("");
  const barcodeVideoRef = useRef<HTMLVideoElement>(null);
  const [weight, setWeight] = useState("1");
  const [productionFrom, setProductionFrom] = useState("2");
  const [productionTo, setProductionTo] = useState("5");
  const [orderQuantityEnabled, setOrderQuantityEnabled] = useState(false);
  const [minimumOrder, setMinimumOrder] = useState("1");
  const [maximumOrder, setMaximumOrder] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([newVariant()]);
  const [bundleEntries, setBundleEntries] = useState<BundleEntry[]>([]);
  const [images, setImages] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveUnconfirmed, setSaveUnconfirmed] = useState(false);
  const [pendingImagePrep, setPendingImagePrep] = useState(0);

  const previews = useMemo(() => images.map(file => URL.createObjectURL(file)), [images]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);
  const variantPreviews = useMemo(() => variants.flatMap(variant => variant.image
    ? [{ id: variant.id, url: URL.createObjectURL(variant.image) }]
    : []), [variants]);
  useEffect(() => () => variantPreviews.forEach(preview => URL.revokeObjectURL(preview.url)), [variantPreviews]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setBranchesLoading(true);
    setBranchesError("");
    fetch("/api/branches", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || result.status !== "success") throw new Error(result.message || "Unable to load branches.");
        return result.data;
      })
      .then(data => {
        if (!active) return;
        setBranches(Array.isArray(data) ? data.map((branch: Record<string, unknown>) => ({
          id: String(branch.id),
          name: String(branch.name || "Branch"),
          city: String(branch.city || ""),
          region: String(branch.region || ""),
        })) : []);
      })
      .catch(error => {
        if (active) setBranchesError(error instanceof Error ? error.message : "Unable to load branches.");
      })
      .finally(() => { if (active) setBranchesLoading(false); });
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    if (!isBarcodeScannerOpen) return;
    let disposed = false;
    let controls: { stop: () => void } | undefined;
    const startScanner = async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (disposed || !barcodeVideoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          barcodeVideoRef.current,
          (result, _error, session) => {
            if (!result || disposed) return;
            const value = result.getText().trim();
            if (!value) return;
            disposed = true;
            session.stop();
            setBarcode(value);
            setIsBarcodeScannerOpen(false);
            setBarcodeScannerError("");
          },
        );
        if (disposed) controls.stop();
      } catch {
        if (!disposed) setBarcodeScannerError("Camera unavailable. Allow camera access over HTTPS, or enter the barcode manually.");
      }
    };
    void startScanner();
    return () => { disposed = true; controls?.stop(); };
  }, [isBarcodeScannerOpen]);

  const bundleCandidates = availableProducts.filter(product => product.productType !== "bundle");
  const selectedProducts = bundleCandidates.filter(product => bundleEntries.some(entry => entry.productId === product.id));
  const bundleStockLimit = selectedProducts.length
    ? Math.min(...selectedProducts.map(product => {
        const entry = bundleEntries.find(item => item.productId === product.id);
        return Math.floor(product.stock / Math.max(1, Number(entry?.quantity || 1)));
      }))
    : 0;

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        setIsBarcodeScannerOpen(false);
        onClose();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, isSaving, onClose]);

  const handleClose = () => {
    setIsBarcodeScannerOpen(false);
    onClose();
  };

  const reset = () => {
    setKind("regular"); setName(""); setLocation(""); setSelectedBranchId("all"); setShortDescription(""); setDescription("");
    setCollection(""); setSizeChartEnabled(false); setSizeChartUrl(""); setPrice(""); setDiscountMode("none"); setDiscountValue("");
    setStock(""); setStatus("ready"); setUnit("pc"); setBarcode(""); setIsBarcodeScannerOpen(false);
    setWeight("1"); setProductionFrom("2"); setProductionTo("5"); setOrderQuantityEnabled(false);
    setMinimumOrder("1"); setMaximumOrder(""); setVariants([newVariant()]); setBundleEntries([]); setImages([]);
  };

  const handleImages = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files || []);
    const valid = incoming.filter(file => ALLOWED_PRODUCT_IMAGE_TYPES.has(file.type) && file.size <= 5 * 1024 * 1024);
    if (valid.length !== incoming.length) toast.error("Use image files up to 5 MB each.");
    event.target.value = "";
    if (!valid.length) return;
    setPendingImagePrep(count => count + 1);
    Promise.all(valid.map(optimizeProductImage))
      .then(optimized => setImages(current => [...current, ...optimized].slice(0, 5)))
      .catch(() => toast.error("Unable to prepare the selected images."))
      .finally(() => setPendingImagePrep(count => Math.max(0, count - 1)));
  };

  const updateVariant = (id: string, key: keyof VariantDraft, value: string | File | null) => {
    setVariants(current => current.map(variant => variant.id === id ? { ...variant, [key]: value } : variant));
  };

  const updateBundleEntry = (productId: string, quantity: string) => {
    setBundleEntries(current => current.map(entry => entry.productId === productId ? { ...entry, quantity } : entry));
  };

  const addBundleProduct = (productId: string) => {
    if (bundleEntries.some(entry => entry.productId === productId)) return;
    if (bundleEntries.length >= 20) return toast.error("A bundle can include up to 20 products.");
    setBundleEntries(current => [...current, { productId, quantity: "1" }]);
  };

  const handleSave = async () => {
    if (saveUnconfirmed) return toast.warning("Check the product list before trying this upload again.");
    if (pendingImagePrep > 0) return toast.error("Wait for image preparation to finish.");
    if (!name.trim()) return toast.error("Product name is required.");
    if (!price || Number(price) < 0) return toast.error("Enter a valid selling price.");
    if (kind !== "bundle" && (!weight || Number(weight) <= 0)) return toast.error("Enter a valid product weight.");
    if (!stock || Number(stock) < 0) return toast.error("Enter a valid stock quantity.");
    if (kind === "bundle" && bundleEntries.length === 0) return toast.error("Select at least one product for this bundle.");
    if (kind === "bundle" && Number(stock) > bundleStockLimit) return toast.error(`Bundle stock cannot exceed ${bundleStockLimit} based on selected product quantities.`);
    if (kind === "variants" && variants.some(variant => !variant.name.trim() || !variant.quantity || Number(variant.quantity) < 0)) {
      return toast.error("Add a name and stock quantity for every variant.");
    }

    setIsSaving(true);
    try {
      const storeId = document.cookie.split(";").map(value => value.trim()).find(value => value.startsWith("store_id="))?.split("=")[1];
      if (!storeId) throw new Error("Store ID not found. Please sign in again.");

      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("description", description);
      formData.append("short_description", shortDescription);
      formData.append("price", price);
      formData.append("type", kind === "regular" ? "single" : kind === "variants" ? "variant" : "bundle");
      formData.append("status", status);
      formData.append("weight", kind === "bundle" ? "1" : weight);
      formData.append("quantity", kind === "variants" ? variants.reduce((sum, variant) => sum + Number(variant.quantity || 0), 0).toString() : stock);
      formData.append("est_prod_days_from", productionFrom);
      formData.append("est_prod_days_to", productionTo);
      formData.append("store_id", storeId);
      if (selectedBranchId !== "all") formData.append("branch_id", selectedBranchId);
      formData.append("discount_type", discountMode === "percentage" ? "percentage" : discountMode === "none" ? "" : "fixed");
      formData.append("discount_mode", discountMode === "sale_price" ? "sale_price" : "amount_off");
      formData.append("discount_value", discountMode === "none" ? "" : discountValue);
      formData.append("unit", unit);
      formData.append("barcode", barcode);
      formData.append("collection", collection);
      formData.append("size_chart_url", sizeChartEnabled ? sizeChartUrl : "");
      formData.append("min_order_quantity", orderQuantityEnabled ? minimumOrder : "");
      formData.append("max_order_quantity", orderQuantityEnabled ? maximumOrder : "");
      formData.append("location", location);
      const uploadFiles = [...images];
      const variantPayload = kind === "variants" ? variants.map(variant => {
        const imageFileIndex = variant.image ? uploadFiles.push(variant.image) - 1 : undefined;
        return {
          size: variant.size || variant.name,
          name: variant.name,
          color: variant.color,
          sku: variant.sku,
          quantity: Number(variant.quantity),
          ...(variant.price ? { price: Number(variant.price) } : {}),
          ...(imageFileIndex !== undefined ? { image_file_index: imageFileIndex } : {}),
        };
      }) : [];
      formData.append("variants", JSON.stringify(variantPayload));
      formData.append("bundle_items", JSON.stringify(kind === "bundle" ? bundleEntries.map(entry => ({
        product_id: entry.productId,
        quantity: Number(entry.quantity),
      })) : []));
      uploadFiles.forEach(file => formData.append("files", file));

      const startedAt = Date.now();
      const existingIds = new Set(availableProducts.map(product => String(product.id)));
      let response: Response | null = null;
      let result: { status?: string; message?: string; data?: Record<string, unknown> } | null = null;
      let requestFailed = false;
      try {
        response = await fetch("/api/products", { method: "POST", body: formData });
        result = await response.json().catch(() => null);
      } catch {
        requestFailed = true;
      }

      const needsReconciliation = requestFailed || !response || response.status === 202 || response.status >= 500 ||
        (response.ok && (!result || result.status !== "success" || !result.data));
      let product = result?.status === "success" ? result.data : null;
      if (needsReconciliation) {
        const checkToast = toast.loading("Upload is taking longer than expected. Checking your product list...");
        product = await findRecentlyCreatedProduct({
          name: name.trim(),
          type: kind === "regular" ? "single" : kind === "variants" ? "variant" : "bundle",
          startedAt,
          existingIds,
        });
        toast.dismiss(checkToast);
        if (!product) {
          setSaveUnconfirmed(true);
          window.dispatchEvent(new CustomEvent("productAdded"));
          toast.warning("We couldn't confirm the upload yet. Your product list has been refreshed; check it before retrying.", { duration: 12000 });
          return;
        }
      } else if (!response?.ok || !product) {
        throw new Error(result?.message || "Unable to create product.");
      }

      const returnedVariants = Array.isArray(product.variants) ? product.variants : [];
      const productImages = Array.isArray(product.product_images) ? product.product_images : [];
      const productStatus = String(product.product_status || "");
      onAddProduct({
        id: String(product.id),
        sku: String(product.product_sku || ""),
        productName: String(product.product_name || name),
        description: String(product.product_description || description || shortDescription),
        stock: Number(product.product_quantity || 0),
        remanent: Number(product.product_quantity || 0),
        sales: Number(product.product_price ?? product.price ?? price),
        status: statusFromApi[productStatus] || productStatus || "Ready Stock",
        createdAt: String(product.created_at || new Date().toISOString()),
        thumbnail: String(productImages[0] || ""),
        variants: returnedVariants.map((variant: Record<string, unknown>, index: number) => ({
          id: String(variant.id || variant.uid || `${product.id}-variant-${index}`),
          size: String(variant.size || variant.name || ""),
          color: String(variant.color || ""),
          price: Number(variant.price || product.product_price || price),
          quantity: Number(variant.quantity || 0),
          image: String(variant.image_url || variant.image || productImages[Number(variant.image_file_index ?? variantPayload[index]?.image_file_index)] || ""),
        })),
        weight: Number(product.product_weight || weight),
        productType: String(product.product_type || (kind === "bundle" ? "bundle" : kind === "variants" ? "variant" : "single")),
      });
      toast.success("Product created.");
      reset();
      handleClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to create product.";
      if (message.includes("may still be processing")) {
        toast.warning(message, { duration: 10000 });
      } else {
        toast.error(message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const section = (title: string, children: React.ReactNode) => (
    <section className="border-b last:border-b-0">
      <h3 className="bg-muted/60 px-4 py-3 text-sm font-semibold text-foreground">{title}</h3>
      <div className="grid gap-4 p-4 sm:grid-cols-2">{children}</div>
    </section>
  );

  const field = (label: string, child: React.ReactNode, optional = false) => (
    <div className="min-w-0 space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}{optional ? " (Optional)" : <span className="text-destructive"> *</span>}</Label>
      {child}
    </div>
  );

  const imagePicker = (
    <div className="sm:col-span-2">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <Label className="text-xs font-medium">Product images <span className="text-muted-foreground">(Optional)</span></Label>
          <p className="mt-1 text-xs text-muted-foreground">Recommended 930 x 1163 px. Up to 5 images, 5 MB each.</p>
        </div>
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs font-medium hover:bg-muted">
          <ImagePlus className="h-4 w-4" /> Add images
          <input type="file" accept="image/*" multiple className="sr-only" onChange={handleImages} />
        </label>
      </div>
      <div className="grid min-h-28 grid-cols-3 gap-2 rounded-md border border-dashed bg-muted/30 p-3 sm:grid-cols-5">
        {previews.map((src, index) => (
          <div key={`${src}-${index}`} className="relative aspect-square overflow-hidden rounded border bg-background">
            <Image src={src} alt={`Product image ${index + 1}`} fill unoptimized className="object-cover" />
            <button type="button" aria-label="Remove image" className="absolute right-1 top-1 rounded-full bg-background p-1 shadow" onClick={() => setImages(current => current.filter((_, imageIndex) => imageIndex !== index))}>
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {images.length === 0 && (
          <label className="col-span-3 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 text-xs text-muted-foreground sm:col-span-5">
            <ImagePlus className="h-5 w-5" /> Drop images here or browse
            <input type="file" accept="image/*" multiple className="sr-only" onChange={handleImages} />
          </label>
        )}
      </div>
    </div>
  );

  const productDetails = section(kind === "bundle" ? "Bundle details" : "Product details", <>
    {field(kind === "bundle" ? "Bundle name" : "Product name", <Input value={name} onChange={event => setName(event.target.value)} placeholder="Enter name" />)}
    {field("Branch", <div className="space-y-1.5">
      <Select value={selectedBranchId} disabled={branchesLoading || Boolean(branchesError)} onValueChange={id => {
        setSelectedBranchId(id);
        setLocation(branches.find(branch => branch.id === id)?.name || "");
      }}>
        <SelectTrigger><SelectValue placeholder={branchesLoading ? "Loading branches..." : "All branches"} /></SelectTrigger>
        <SelectContent className="z-[80]">
          <SelectItem value="all">All branches</SelectItem>
          {branches.map(branch => <SelectItem key={branch.id} value={branch.id}>{[branch.name, branch.city, branch.region].filter(Boolean).join(" · ")}</SelectItem>)}
        </SelectContent>
      </Select>
      {branchesError ? <p role="alert" className="text-xs text-destructive">{branchesError} Close and reopen the form to retry.</p>
        : !branchesLoading && branches.length === 0 && <p className="text-xs text-muted-foreground">No branches yet. This product will be available across all branches.</p>}
    </div>, true)}
    {imagePicker}
    {field("Short description", <Input value={shortDescription} onChange={event => setShortDescription(event.target.value)} maxLength={180} placeholder="A short summary" />, true)}
    {field("Long description", <Textarea value={description} onChange={event => setDescription(event.target.value)} rows={4} placeholder="Describe this product" className="sm:col-span-2" />, true)}
    {field("Collection", <Input value={collection} onChange={event => setCollection(event.target.value)} placeholder="Enter collection name" />, true)}
    <div className="flex items-center justify-between rounded-md border px-3 py-2 sm:col-span-2">
      <div><p className="text-sm font-medium">Size chart</p><p className="text-xs text-muted-foreground">Attach sizing information to this product.</p></div>
      <Switch checked={sizeChartEnabled} onCheckedChange={setSizeChartEnabled} />
    </div>
    {sizeChartEnabled && field("Size chart link", <Input value={sizeChartUrl} onChange={event => setSizeChartUrl(event.target.value)} placeholder="https://" />, true)}
  </>);

  const discountPreviewPrice = discountMode === "sale_price"
    ? Number(discountValue || 0)
    : discountMode === "percentage"
      ? Number(price || 0) * (1 - Number(discountValue || 0) / 100)
      : discountMode === "amount_off"
        ? Math.max(0, Number(price || 0) - Number(discountValue || 0))
        : Number(price || 0);

  const pricing = section(kind === "bundle" ? "Bundle pricing" : "Product pricing", <>
    {field(`Selling price (${currency})`, <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currencySymbol}</span><Input className="pl-8" type="number" min="0" value={price} onChange={event => setPrice(event.target.value)} placeholder="Enter amount" /></div>)}
    {field("Discount", <Select value={discountMode} onValueChange={value => { setDiscountMode(value); if (value === "none") setDiscountValue(""); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No discount</SelectItem><SelectItem value="percentage">Percentage off</SelectItem><SelectItem value="amount_off">Amount off</SelectItem>{kind === "regular" && <SelectItem value="sale_price">Set discounted price</SelectItem>}</SelectContent></Select>, true)}
    {discountMode !== "none" && field(discountMode === "percentage" ? "Discount (%)" : discountMode === "sale_price" ? `Discounted price (${currency})` : `Amount off (${currency})`, <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{discountMode === "percentage" ? "%" : currencySymbol}</span><Input className="pl-8" type="number" min="0.01" max={discountMode === "percentage" ? 100 : undefined} value={discountValue} onChange={event => setDiscountValue(event.target.value)} placeholder={discountMode === "sale_price" ? "Enter sale price" : "Enter discount"} /></div>, true)}
    {discountMode !== "none" && price && <p className="text-xs text-muted-foreground sm:col-span-2">Customer price preview: {currencySymbol}{(discountMode === "sale_price" ? Number(discountValue || 0) : discountMode === "percentage" ? Number(price) * (1 - Number(discountValue || 0) / 100) : Number(price) - Number(discountValue || 0)).toLocaleString()} before any applicable platform markup.</p>}
    <div className="sm:col-span-2"><ProductMarkupPreview basePrice={String(discountPreviewPrice)} /></div>
  </>);

  const inventory = section(kind === "bundle" ? "Bundle inventory" : "Product inventory", <>
    {kind === "bundle" && <p className="text-xs text-muted-foreground sm:col-span-2">Bundle quantity cannot exceed available component stock. Current maximum: {bundleStockLimit}.</p>}
    {field("Stock quantity", <Input type="number" min="0" value={stock} onChange={event => setStock(event.target.value)} placeholder="Enter quantity" />)}
    {field("Status", <Select value={status} onValueChange={setStatus}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent className="z-[80]"><SelectItem value="ready">Ready stock</SelectItem><SelectItem value="made-to-order">Made to order</SelectItem><SelectItem value="out-of-stock">Out of stock</SelectItem></SelectContent></Select>, true)}
    {field("Unit", <Select value={unit} onValueChange={setUnit}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent className="z-[80]">{UNIT_OPTIONS.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select>, true)}
    {field("Barcode", <div className="space-y-2">
      <div className="flex gap-2"><Input value={barcode} onChange={event => setBarcode(event.target.value)} placeholder="Enter barcode" /><Button type="button" variant="outline" size="icon" title="Scan barcode" aria-label="Scan barcode" onClick={() => { setBarcodeScannerError(""); setIsBarcodeScannerOpen(value => !value); }}><Camera className="h-4 w-4" /></Button></div>
      {isBarcodeScannerOpen && <div className="space-y-2 rounded-md border p-2"><video ref={barcodeVideoRef} muted playsInline className="aspect-video max-h-48 w-full rounded bg-black object-cover" /><Button type="button" variant="outline" size="sm" onClick={() => setIsBarcodeScannerOpen(false)}>Stop scanning</Button></div>}
      {barcodeScannerError && <p role="alert" className="text-xs text-destructive">{barcodeScannerError}</p>}
    </div>, true)}
    {kind !== "bundle" && field("Weight (kg)", <Input type="number" min="0.1" step="0.1" value={weight} onChange={event => setWeight(event.target.value)} />)}
    {kind !== "bundle" && <>
      {field("Production days (from)", <Input type="number" min="0" value={productionFrom} onChange={event => setProductionFrom(event.target.value)} />)}
      {field("Production days (to)", <Input type="number" min="0" value={productionTo} onChange={event => setProductionTo(event.target.value)} />)}
    </>}
    <div className="flex items-center justify-between rounded-md border px-3 py-2 sm:col-span-2">
      <div><p className="text-sm font-medium">Order quantity limits</p><p className="text-xs text-muted-foreground">Set minimum and maximum quantities per order.</p></div>
      <Switch checked={orderQuantityEnabled} onCheckedChange={setOrderQuantityEnabled} />
    </div>
    {orderQuantityEnabled && <>
      {field("Minimum quantity", <Input type="number" min="1" value={minimumOrder} onChange={event => setMinimumOrder(event.target.value)} />)}
      {field("Maximum quantity", <Input type="number" min={minimumOrder} value={maximumOrder} onChange={event => setMaximumOrder(event.target.value)} placeholder="No maximum" />, true)}
    </>}
  </>);

  const variantEditor = kind === "variants" && (
    <section className="border-b">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/60 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold">Product variations</h3>
          <p className="mt-1 text-xs text-muted-foreground">{variants.length} of 100 variations</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={variants.length >= 100} onClick={() => setVariants(current => [...current, newVariant()])}>
          <Plus className="mr-2 h-4 w-4" />Add variation
        </Button>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-xs text-muted-foreground">Add a row for each sellable combination. Enter a selling price only when it differs from the product price.</p>
        {variants.map((variant, index) => {
          const preview = variantPreviews.find(item => item.id === variant.id);
          return <div key={variant.id} className="rounded-md border p-3">
            <div className="mb-3 flex items-center justify-between"><p className="text-sm font-medium">Variant {index + 1}</p>{variants.length > 1 && <Button type="button" variant="ghost" size="icon" aria-label="Remove variant" onClick={() => setVariants(current => current.filter(item => item.id !== variant.id))}><X className="h-4 w-4" /></Button>}</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {field("Variant name", <Input value={variant.name} onChange={event => updateVariant(variant.id, "name", event.target.value)} placeholder="e.g. Black / Medium" />)}
              {field("Size", <Input value={variant.size} onChange={event => updateVariant(variant.id, "size", event.target.value)} placeholder="Optional" />, true)}
              {field("Colour", <Input value={variant.color} onChange={event => updateVariant(variant.id, "color", event.target.value)} placeholder="e.g. Black" />, true)}
              {field("SKU", <Input value={variant.sku} onChange={event => updateVariant(variant.id, "sku", event.target.value)} placeholder="Variant SKU" />, true)}
              {field("Selling price (optional)", <Input type="number" min="0" value={variant.price} onChange={event => updateVariant(variant.id, "price", event.target.value)} placeholder={price || "Same as product price"} />)}
              {field("Stock quantity", <Input type="number" min="0" value={variant.quantity} onChange={event => updateVariant(variant.id, "quantity", event.target.value)} placeholder="0" />)}
              <div className="space-y-1.5">
                <Label htmlFor={`variant-image-${variant.id}`} className="text-xs text-muted-foreground">Variant image (Optional)</Label>
                <div className="flex items-center gap-3">
                  {preview && <Image src={preview.url} alt={`${variant.name || `Variant ${index + 1}`} preview`} width={40} height={40} unoptimized className="h-10 w-10 rounded border object-cover" />}
                  <Input id={`variant-image-${variant.id}`} type="file" accept="image/*" className="text-xs" onChange={event => {
                    const file = event.target.files?.[0] || null;
                    if (file && (!ALLOWED_PRODUCT_IMAGE_TYPES.has(file.type) || file.size > 5 * 1024 * 1024)) {
                      toast.error("Use an image file up to 5 MB.");
                      event.target.value = "";
                      return;
                    }
                    event.target.value = "";
                    if (!file) return updateVariant(variant.id, "image", null);
                    setPendingImagePrep(count => count + 1);
                    optimizeProductImage(file)
                      .then(optimized => updateVariant(variant.id, "image", optimized))
                      .catch(() => toast.error("Unable to prepare this variant image."))
                      .finally(() => setPendingImagePrep(count => Math.max(0, count - 1)));
                  }} />
                  {variant.image && <Button type="button" variant="ghost" size="icon" aria-label="Remove variant image" onClick={() => updateVariant(variant.id, "image", null)}><X className="h-4 w-4" /></Button>}
                </div>
              </div>
            </div>
          </div>;
        })}
      </div>
    </section>
  );

  const bundlePicker = kind === "bundle" && (
    <section className="border-b">
      <h3 className="bg-muted/60 px-4 py-3 text-sm font-semibold">Select products</h3>
      <div className="space-y-3 p-4">
        {availableProducts.length === 0 ? <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">No products are available to add to this bundle.</p> : (
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {bundleCandidates.map(product => {
              const selected = bundleEntries.find(entry => entry.productId === product.id);
              return <div key={product.id} className="flex items-center gap-3 rounded-md border p-3">
                <input aria-label={`Select ${product.productName}`} type="checkbox" checked={!!selected} onChange={event => event.target.checked ? addBundleProduct(product.id) : setBundleEntries(current => current.filter(entry => entry.productId !== product.id))} />
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded border bg-muted">{typeof product.thumbnail === "string" && product.thumbnail && <Image src={product.thumbnail} alt="" fill unoptimized className="object-cover" />}</div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{product.productName}</p><p className="text-xs text-muted-foreground">{product.sku} · {product.stock} in stock</p></div>
                {selected && <Input aria-label={`Quantity of ${product.productName}`} className="w-20" type="number" min="1" max={product.stock} value={selected.quantity} onChange={event => updateBundleEntry(product.id, event.target.value)} />}
              </div>;
            })}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Select up to 20 products. Bundle products cannot contain other bundles.</p>
      </div>
    </section>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-2 sm:p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !isSaving) handleClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="retail-product-title" className="flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border bg-background shadow-xl">
        <header className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
          <div><p className="text-xs text-muted-foreground">Products</p><h2 id="retail-product-title" className="text-lg font-semibold">Create product</h2></div>
          <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={handleClose} disabled={isSaving}><X className="h-5 w-5" /></Button>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="border-b p-4 sm:p-6">
            <p className="text-sm font-semibold">Select product type</p>
            <p className="mt-1 text-xs text-muted-foreground">Choose how customers can buy this product.</p>
            <div className="mt-3 grid gap-2 md:grid-cols-3">
              {PRODUCT_TYPES.map(option => {
                const Icon = option.icon;
                const active = kind === option.id;
                return <button key={option.id} type="button" onClick={() => setKind(option.id)} className={`relative flex min-h-20 items-start gap-3 rounded-md border p-3 text-left transition-colors ${active ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}>
                  <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md ${active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><Icon className="h-4 w-4" /></span>
                  <span><span className="block text-sm font-semibold">{option.title}</span><span className="mt-1 block text-xs text-muted-foreground">{option.description}</span></span>
                  {active && <Check className="absolute right-2 top-2 h-4 w-4 text-primary" />}
                </button>;
              })}
            </div>
          </div>
          {productDetails}
          {kind === "bundle" ? bundlePicker : variantEditor}
          {pricing}
          {inventory}
          {saveUnconfirmed && <div role="status" className="m-4 flex flex-col gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-left text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <span>Upload status is still unknown. Check the product list before allowing another attempt.</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setSaveUnconfirmed(false)}>I checked; allow retry</Button>
          </div>}
        </main>
        <footer className="flex items-center justify-between gap-3 border-t bg-background px-4 py-3 sm:px-6">
          <Button type="button" variant="ghost" onClick={reset} disabled={isSaving || saveUnconfirmed}>Clear fields</Button>
          <div className="flex gap-2"><Button type="button" variant="outline" onClick={handleClose} disabled={isSaving || pendingImagePrep > 0}>Cancel</Button><Button type="button" onClick={handleSave} disabled={isSaving || pendingImagePrep > 0 || saveUnconfirmed}>{isSaving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving</> : pendingImagePrep > 0 ? "Preparing images" : saveUnconfirmed ? "Check product list" : kind === "bundle" ? "Save bundle" : "Add product"}</Button></div>
        </footer>
      </div>
    </div>
  );
}
