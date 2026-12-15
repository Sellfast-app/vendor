"use client";

import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Copy, ExternalLink, Loader2, ImageIcon, CreditCard, ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import EditIcon from "@/components/svgIcons/Edit";
import SaveIcon from "@/components/svgIcons/SaveIcon";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import QrIcon from "@/components/svgIcons/QrIcon";
import LinkIcon from "@/components/svgIcons/LinkIcon";
import PaymentMethods from "./PaymentMethods";
import LogisticsSettings from "./LogisticsSettings";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { isV2FoodBusiness, isV2TicketingBusiness } from "@/lib/v2";

interface BrandColor {
  primary: string;
  secondary: string;
  accent: string;
  text: string;
}

interface StorefrontAnnouncement {
  enabled: boolean;
  message: string;
  background_color: string;
  text_color: string;
}

interface StoreMetadata {
  owner_name?: string;
  address?: string;
  address_line_2?: string;
  city?: string;
  state?: string;
  post_code?: string;
  phone?: string;
  email?: string;
  instagram?: string;
  facebook?: string;
  twitter?: string;
  x?: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  brand_color?: BrandColor;
  storefront_announcement?: StorefrontAnnouncement;
  storefront_footer_image?: string;
  storefront_about_us?: string;
  storefront_contact_us?: string;
  storefront_terms_of_use?: string;
  storefront_return_policy?: string;
  storefront_carousel_slides?: CarouselSlide[];
}

interface CarouselSlide {
  image: string;
  title: string;
  description: string;
}

interface StoreDetails {
  storeName: string;
  storeType: string;
  whatsappNumber: string;
  countryCode: string;
  location: string;
  bio: string;
  customUrl: string;
  botUrl: string;
  logo?: string | null;
  banner?: string | null;
  banner_style?: "portrait" | "carousel";
  banner_images?: string[];
  carouselSlides?: CarouselSlide[];
  is_manually_closed?: boolean;
  metadata?: StoreMetadata;
  enabled_fulfillment_modes?: string[];
}

interface StorePaymentMethod {
  provider: string;
  subAccountIdentifier?: string | null;
}

type PaymentMethodKey = "paystack" | "klump" | "crypto";

const isCryptoProvider = (provider: string) => {
  const normalizedProvider = provider.toLowerCase();
  return normalizedProvider === "crypto" || normalizedProvider === "kuvarpay";
};

const formatInternationalPhone = (phone: string, countryCode: string) => {
  const digits = phone.replace(/\D/g, "");
  const codeDigits = countryCode.replace(/\D/g, "");
  if (!digits || !codeDigits) return "";
  const localNumber = digits.startsWith(codeDigits) ? digits.slice(codeDigits.length) : digits;
  return `+${codeDigits}${localNumber.replace(/^0+/, "")}`;
};

type Meridiem = "AM" | "PM";

interface StoreAvailabilityEntry {
  day: string;
  openTime: string;
  closeTime: string;
}

interface AvailabilityDay {
  day: string;
  enabled: boolean;
  openingHour: string;
  openingMinute: string;
  openingPeriod: Meridiem;
  closingHour: string;
  closingMinute: string;
  closingPeriod: Meridiem;
}

const defaultAvailability: AvailabilityDay[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
].map((day) => ({
  day,
  enabled: false,
  openingHour: "00",
  openingMinute: "00",
  openingPeriod: "AM",
  closingHour: "00",
  closingMinute: "00",
  closingPeriod: "AM",
}));

const hours = Array.from({ length: 13 }, (_, index) =>
  String(index).padStart(2, "0")
);

const minutes = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, "0")
);

const parseApiResponse = async (response: Response) => {
  const responseText = await response.text();

  if (!responseText) return {};

  try {
    return JSON.parse(responseText);
  } catch {
    return {
      error: responseText,
      message: responseText,
    };
  }
};

const getCookieValue = (name: string) => {
  if (typeof document === "undefined") return null;
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop()?.split(";").shift() || null;
  return null;
};

const fromTwentyFourHourTime = (time: string) => {
  const [hourValue = "00", minuteValue = "00"] = time.split(":");
  const numericHour = Number(hourValue);
  const period: Meridiem = numericHour >= 12 ? "PM" : "AM";
  const hour =
    numericHour === 0
      ? "00"
      : String(numericHour > 12 ? numericHour - 12 : numericHour).padStart(
          2,
          "0"
        );

  return {
    hour,
    minute: minuteValue.padStart(2, "0"),
    period,
  };
};

const mapStoreAvailability = (
  entries: StoreAvailabilityEntry[]
): AvailabilityDay[] => {
  const entriesByDay = new Map(entries.map((entry) => [entry.day, entry]));

  return defaultAvailability.map((defaultDay) => {
    const entry = entriesByDay.get(defaultDay.day);
    if (!entry) return { ...defaultDay };

    const opening = fromTwentyFourHourTime(entry.openTime);
    const closing = fromTwentyFourHourTime(entry.closeTime);

    return {
      ...defaultDay,
      enabled: true,
      openingHour: opening.hour,
      openingMinute: opening.minute,
      openingPeriod: opening.period,
      closingHour: closing.hour,
      closingMinute: closing.minute,
      closingPeriod: closing.period,
    };
  });
};

function StorefrontComponent() {
  const [isEditingStorefront, setIsEditingStorefront] = useState(false);
  const [isEditingAppearance, setIsEditingAppearance] = useState(false);
  const [isEditingDeliveryMethod, setIsEditingDeliveryMethod] = useState(false);
  const [showDeleteSection, setShowDeleteSection] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [storefrontUrl, setStorefrontUrl] = useState("");
  const [webchatUrl, setWebchatUrl] = useState("");
  const [linkinbioUrl, setLinkinbioUrl] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isUploadingBannerImages, setIsUploadingBannerImages] = useState(false);
  const [isUploadingFooterImage, setIsUploadingFooterImage] = useState(false);
  const [isSavingAppearance, setIsSavingAppearance] = useState(false);
  const [isSavingDeliveryMethod, setIsSavingDeliveryMethod] = useState(false);
  const [isEditingPaymentMethod, setIsEditingPaymentMethod] = useState(false);
  const [isSavingPaymentMethod, setIsSavingPaymentMethod] = useState(false);
  const [isLoadingPaymentMethods, setIsLoadingPaymentMethods] = useState(false);
  const [isSavingAvailability, setIsSavingAvailability] = useState(false);
  const [isFoodVendor, setIsFoodVendor] = useState(false);
  const [isTicketVendor, setIsTicketVendor] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const bannerImagesInputRef = useRef<HTMLInputElement>(null);
  const footerImageInputRef = useRef<HTMLInputElement>(null);

  const [storefrontData, setStorefrontData] = useState<StoreDetails>({
    storeName: "",
    storeType: "",
    whatsappNumber: "",
    countryCode: "+234",
    location: "Lagos",
    bio: "",
    customUrl: "www.swiftree.com/cassandrakitchen",
    botUrl: "",
    logo: null,
    banner: null,
    banner_style: "portrait",
    banner_images: [],
  });

  const [savedBrandColor, setSavedBrandColor] = useState<BrandColor>({
    primary: "#005B14",
    secondary: "#4FCA6A",
    accent: "#E8F5E9",
    text: "#111827",
  });
  const [savedAnnouncement, setSavedAnnouncement] = useState<StorefrontAnnouncement>({
    enabled: false,
    message: "",
    background_color: "#005B14",
    text_color: "#FFFFFF",
  });
  const [availabilityEnabled, setAvailabilityEnabled] = useState(true);
  const [isStoreManuallyClosed, setIsStoreManuallyClosed] = useState(false);
  const [isUpdatingStoreStatus, setIsUpdatingStoreStatus] = useState(false);
  const [availability, setAvailability] =
    useState<AvailabilityDay[]>(defaultAvailability);
  const [paymentMethods, setPaymentMethods] = useState<Record<PaymentMethodKey, boolean>>({
    paystack: true,
    klump: false,
    crypto: false,
  });
  const [savedPaymentMethods, setSavedPaymentMethods] = useState<StorePaymentMethod[]>([]);
  const [kuvarpayBanks, setKuvarpayBanks] = useState<{ code: string; name: string }[]>([]);
  const [selectedKuvarpayBankCode, setSelectedKuvarpayBankCode] = useState("");
  const [kuvarpayAccountNumber, setKuvarpayAccountNumber] = useState("");

  // ── Delivery methods state — now includes relay ───────────────────────────
  const [deliveryMethods, setDeliveryMethods] = useState({
    pickup: false,
    sendbox: false,
    vendor: false,
    gig: false,
    relay: false, // ← NEW
  });

  const updateAvailabilityDay = (
    index: number,
    field: keyof Omit<AvailabilityDay, "day">,
    value: string | boolean
  ) => {
    setAvailability((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  };

  const resetAvailability = () => {
    setAvailability(defaultAvailability.map((item) => ({ ...item })));
  };

  const toTwentyFourHourTime = (
    hour: string,
    minute: string,
    period: Meridiem
  ) => {
    const numericHour = Number(hour);
    const convertedHour =
      period === "AM"
        ? numericHour % 12
        : numericHour === 12
          ? 12
          : numericHour + 12;

    return `${String(convertedHour).padStart(2, "0")}:${minute}`;
  };

  const updateStoreClosure = async (closed: boolean) => {
    if (isUpdatingStoreStatus) return;
    setIsUpdatingStoreStatus(true);
    try {
      const response = await fetch("/api/store/manual-closure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_manually_closed: closed }),
      });
      const result = await parseApiResponse(response);
      if (!response.ok || result.status !== "success") {
        throw new Error(result.message || "Could not update store status");
      }
      setIsStoreManuallyClosed(closed);
      toast.success(closed ? "Store closed" : "Store reopened");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update store status");
    } finally {
      setIsUpdatingStoreStatus(false);
    }
  };

  const saveAvailability = async () => {
    if (isSavingAvailability) return;

    const availableDateTimes = availability
      .filter((item) => item.enabled)
      .map((item) => ({
        day: item.day,
        openTime: toTwentyFourHourTime(
          item.openingHour,
          item.openingMinute,
          item.openingPeriod
        ),
        closeTime: toTwentyFourHourTime(
          item.closingHour,
          item.closingMinute,
          item.closingPeriod
        ),
      }));

    if (availableDateTimes.length === 0) {
      toast.error("Enable at least one day before saving availability");
      return;
    }

    setIsSavingAvailability(true);
    try {
      const response = await fetch("/api/store/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availableDateTimes }),
      });
      const result = await parseApiResponse(response);

      if (!response.ok) {
        throw new Error(
          result.error || result.message || "Failed to save availability"
        );
      }

      toast.success(
        result.message || "Availability saved successfully"
      );
    } catch (error) {
      console.error("Error saving availability:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save availability"
      );
    } finally {
      setIsSavingAvailability(false);
    }
  };

  useEffect(() => {
    const fetchStoreData = async () => {
      try {
        setIsLoading(true);
        console.log('🔄 Starting to fetch store data...');

        const response = await fetch('/api/store');

        if (!response.ok) {
          const errorData = await parseApiResponse(response);
          throw new Error(errorData.message || 'Failed to fetch store data');
        }

        const result = await parseApiResponse(response);

        console.log('📦 Full API response:', result);
        console.log('📦 Store details data:', result.data?.storeDetails);

        if (result.status === 'success' && result.data?.storeDetails) {
          const storeDetails = result.data.storeDetails;
          setIsStoreManuallyClosed(Boolean(storeDetails.is_manually_closed));
          if (storeDetails.store_url) {
            setStorefrontUrl(storeDetails.store_url);
            document.cookie = `store_url=${encodeURIComponent(storeDetails.store_url)}; path=/; max-age=2592000; SameSite=Lax`;
          }
          const metadata = storeDetails.metadata || {};
          const linkInBioHandle = String(storeDetails.store_slug || "").trim();
          const linkInBioBase = process.env.NEXT_PUBLIC_LINKINBIO_BASE_URL?.trim().replace(/\/+$/, "");
          setLinkinbioUrl(linkInBioBase && linkInBioHandle ? `${linkInBioBase}/${encodeURIComponent(linkInBioHandle)}` : "");
          const brandColor = metadata.brand_color || {};
          const resolvedBrandColor: BrandColor = {
            primary: brandColor.primary || "#005B14",
            secondary: brandColor.secondary || "#4FCA6A",
            accent: brandColor.accent || "#E8F5E9",
            text: brandColor.text || "#111827",
          };
          const resolvedAnnouncement: StorefrontAnnouncement = {
            enabled: metadata.storefront_announcement?.enabled || false,
            message: metadata.storefront_announcement?.message || "",
            background_color: metadata.storefront_announcement?.background_color || resolvedBrandColor.primary,
            text_color: metadata.storefront_announcement?.text_color || "#FFFFFF",
          };
          metadata.brand_color = resolvedBrandColor;
          metadata.storefront_announcement = resolvedAnnouncement;
          setSavedBrandColor(resolvedBrandColor);
          setSavedAnnouncement(resolvedAnnouncement);

          // ── Detect food vendor ──────────────────────────────────────────
          const businessType: string = metadata.v2?.business_type || storeDetails.business_type || '';
          const isFood = isV2FoodBusiness(businessType);
          setIsTicketVendor(isV2TicketingBusiness(businessType));
          setIsFoodVendor(isFood);

          let countryCode = "+234";
          const registeredPhone = String(storeDetails.vendor_whatsapp_number || metadata.phone || "");
          const countryCodes = ["+234", "+254", "+233", "+27"];
          countryCode = countryCodes.find((code) => registeredPhone.startsWith(code)) || "+234";
          let formattedPhone = registeredPhone.replace(/^\+/, "");
          const countryDigits = countryCode.slice(1);
          if (formattedPhone.startsWith(countryDigits)) formattedPhone = formattedPhone.slice(countryDigits.length);
          if (formattedPhone.startsWith("0")) formattedPhone = formattedPhone.slice(1);

          const storedModes = storeDetails.enabled_fulfillment_modes || [];
          const enabledModes = isFood ? storedModes : storedModes.filter((mode: string) => mode !== 'relay');
          const storeAvailability = Array.isArray(storeDetails.availability)
            ? storeDetails.availability.filter(
                (entry: unknown): entry is StoreAvailabilityEntry => {
                  if (!entry || typeof entry !== "object") return false;
                  const value = entry as Partial<StoreAvailabilityEntry>;
                  return (
                    typeof value.day === "string" &&
                    typeof value.openTime === "string" &&
                    typeof value.closeTime === "string"
                  );
                }
              )
            : [];

          setAvailability(mapStoreAvailability(storeAvailability));

          // ── Set delivery methods including relay ────────────────────────
          setDeliveryMethods({
            pickup: enabledModes.includes('pickup'),
            sendbox: enabledModes.includes('sendbox'),
            vendor: enabledModes.includes('vendor'),
            gig: enabledModes.includes('gig'),
            relay: isFood && enabledModes.includes('relay'),
          });

          console.log('✅ Loaded delivery methods:', enabledModes);

          setStorefrontData(prev => ({
            ...prev,
            storeName: storeDetails.store_name || "",
            storeType: storeDetails.business_type || "",
            bio: storeDetails.store_description || "",
            whatsappNumber: formattedPhone,
            countryCode: countryCode,
            location: metadata.city || "Lagos",
            logo: storeDetails.logo || null,
            banner: storeDetails.banner || null,
            banner_images: Array.isArray(storeDetails.banner_images)
              ? storeDetails.banner_images
              : Array.isArray(metadata.storefront_banner_images)
                ? metadata.storefront_banner_images
                : storeDetails.banner
                  ? [storeDetails.banner]
                : [],
            carouselSlides: Array.isArray(metadata.storefront_carousel_slides)
              ? metadata.storefront_carousel_slides
              : [],
            banner_style: storeDetails.banner_style || metadata.storefront_banner_style || "portrait",
            botUrl: storeDetails.bot_url || "",
            metadata: metadata,
            enabled_fulfillment_modes: enabledModes
          }));

          console.log('✅ Store data loaded successfully');
          toast.success('Store data loaded successfully');
        } else {
          console.warn('⚠️ No store details found in response');
          toast.warning('No store data found');
        }
      } catch (error) {
        console.error('❌ Error fetching store data:', error);
        toast.error(error instanceof Error ? error.message : 'Failed to load store data');
      } finally {
        setIsLoading(false);
      }
    };

    fetchStoreData();
  }, []);

  const loadPaymentMethods = async (storeId: string) => {
    setIsLoadingPaymentMethods(true);
    try {
      const response = await fetch(`/api/payments/store/${storeId}/methods`);
      const result = await parseApiResponse(response);

      if (!response.ok) {
        throw new Error(result.message || "Failed to load payment methods");
      }

      const methods: StorePaymentMethod[] = Array.isArray(result.data) ? result.data : [];
      setSavedPaymentMethods(methods);
      setPaymentMethods({
        paystack: true,
        klump: methods.some((method) => method.provider === "klump"),
        crypto: methods.some((method) => isCryptoProvider(method.provider)),
      });
    } catch (error) {
      console.error("Error loading payment methods:", error);
      setSavedPaymentMethods([]);
      setPaymentMethods((current) => ({ ...current, paystack: true }));
    } finally {
      setIsLoadingPaymentMethods(false);
    }
  };

  useEffect(() => {
    const storeId = getCookieValue("store_id");
    if (!storeId) return;

    loadPaymentMethods(storeId);
  }, []);

  useEffect(() => {
    const fetchKuvarpayBanks = async () => {
      if (!isEditingPaymentMethod || !paymentMethods.crypto || kuvarpayBanks.length > 0) return;

      try {
        const response = await fetch("/api/payments/banks?provider=kuvarpay");
        const result = await parseApiResponse(response);

        if (!response.ok) {
          throw new Error(result.message || "Failed to load banks");
        }

        setKuvarpayBanks(Array.isArray(result.data) ? result.data : []);
      } catch (error) {
        console.error("Error loading kuvarpay banks:", error);
        toast.error(error instanceof Error ? error.message : "Failed to load banks");
      }
    };

    fetchKuvarpayBanks();
  }, [isEditingPaymentMethod, kuvarpayBanks.length, paymentMethods.crypto]);

  useEffect(() => {
    console.log('🔄 storefrontData updated:', storefrontData);
  }, [storefrontData]);

  useEffect(() => {
    const getCookie = (name: string) => {
      const value = `; ${document.cookie}`;
      const parts = value.split(`; ${name}=`);
      if (parts.length === 2) return parts.pop()?.split(';').shift();
      return null;
    };

    const urlFromCookie = getCookie("store_url");
    if (urlFromCookie) {
      try {
        setStorefrontUrl(decodeURIComponent(urlFromCookie));
      } catch {
        setStorefrontUrl(urlFromCookie);
      }
    }

    const storeId = getCookie("store_id");
    if (storeId) {
      const decodedStoreId = decodeURIComponent(storeId);
      const webchatBase = (
        process.env.NEXT_PUBLIC_WEBCHAT_BASE_URL || "https://webchat.swiftree.app"
      ).replace(/\/+$/, "");
      setWebchatUrl(`${webchatBase}/?storeId=${encodeURIComponent(decodedStoreId)}`);
    }
  }, []);

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) { toast.error('Please select an image file'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image size must be less than 5MB'); return; }

    setIsUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const response = await fetch('/api/store', { method: 'POST', body: formData });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Failed to upload logo');
      const newLogo = result.data?.logo || result.data?.logo_url || result.data?.store?.logo || result.data?.store?.logo_url;
      if (newLogo) setStorefrontData(prev => ({ ...prev, logo: newLogo }));
      toast.success('Logo uploaded successfully!');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (error) {
      console.error('❌ Logo upload error:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to upload logo');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleBannerUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) { toast.error('Please select a JPEG, PNG, or WebP image file'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('Banner size must be less than 10MB'); return; }

    setIsUploadingBanner(true);
    try {
      const formData = new FormData();
      formData.append('banner', file);
      const response = await fetch('/api/store/banner', { method: 'POST', body: formData });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Failed to upload banner');
      const newBanner = result.data?.banner || result.data?.store?.banner;
      if (newBanner) {
        setStorefrontData(prev => ({
          ...prev,
          banner: newBanner,
          // Portrait fallback: keep banner as the first image in the carousel
          banner_images: prev.banner_images?.length ? prev.banner_images : [newBanner],
          banner_style: "portrait",
        }));
      }
      toast.success('Banner uploaded successfully!');
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    } catch (error) {
      console.error('❌ Banner upload error:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to upload banner');
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleFooterImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please select a JPEG, PNG, or WebP image file');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Footer image must be 10MB or smaller');
      return;
    }

    setIsUploadingFooterImage(true);
    try {
      const formData = new FormData();
      formData.append('footer_image', file);
      const response = await fetch('/api/store/footer-image', { method: 'POST', body: formData });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || result.message || 'Failed to upload footer image');
      const footerImage = result.data?.footer_image;
      if (footerImage) {
        setStorefrontData((previous) => ({
          ...previous,
          metadata: { ...previous.metadata, storefront_footer_image: footerImage },
        }));
      }
      toast.success('Footer image updated');
      if (footerImageInputRef.current) footerImageInputRef.current.value = '';
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to upload footer image');
    } finally {
      setIsUploadingFooterImage(false);
    }
  };

  const handleBannerImagesUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const invalid = files.some((f) => !allowedTypes.includes(f.type));
    if (invalid) { toast.error('All banner images must be JPEG, PNG, or WebP'); return; }

    const tooLarge = files.some((f) => f.size > 10 * 1024 * 1024);
    if (tooLarge) { toast.error('Each banner image must be less than 10MB'); return; }

    setIsUploadingBannerImages(true);
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append('banner_images', file));
      (storefrontData.banner_images || []).forEach((image) => formData.append('existing_images', image));
      formData.append('carousel_slides', JSON.stringify(storefrontData.carouselSlides || []));

      const response = await fetch('/api/store/banner-images', { method: 'POST', body: formData });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Failed to upload banner images');

      const newImages = result.data?.banner_images || result.data?.images || [];
      if (Array.isArray(newImages) && newImages.length > 0) {
        setStorefrontData(prev => ({
          ...prev,
          banner_images: newImages,
          carouselSlides: Array.isArray(result.data?.carousel_slides)
            ? result.data.carousel_slides
            : newImages.map((image: string, index: number) => ({
                image,
                title: prev.carouselSlides?.[index]?.title || "",
                description: prev.carouselSlides?.[index]?.description || "",
              })),
          banner_style: "carousel",
        }));
      }
      toast.success('Banner images uploaded successfully!');
      if (bannerImagesInputRef.current) bannerImagesInputRef.current.value = '';
    } catch (error) {
      console.error('❌ Banner images upload error:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to upload banner images');
    } finally {
      setIsUploadingBannerImages(false);
    }
  };

  const handleEditStorefront = () => setIsEditingStorefront(true);
  const handleCancelStorefront = () => setIsEditingStorefront(false);

  const handleSaveStorefront = async () => {
    try {
      toast.loading('Saving changes...');
      const formattedPhone = formatInternationalPhone(storefrontData.whatsappNumber, storefrontData.countryCode);

      const requestBody = {
        store_name: storefrontData.storeName,
        store_description: storefrontData.bio,
        metadata: {
          ...storefrontData.metadata,
          owner_name: storefrontData.metadata?.owner_name || "",
          address: storefrontData.metadata?.address || "",
          address_line_2: storefrontData.metadata?.address_line_2 || "",
          city: storefrontData.location,
          state: storefrontData.metadata?.state || storefrontData.location,
          post_code: storefrontData.metadata?.post_code || "",
          phone: formattedPhone,
          email: storefrontData.metadata?.email || "",
          instagram: storefrontData.metadata?.instagram || "",
          facebook: storefrontData.metadata?.facebook || "",
          twitter: storefrontData.metadata?.twitter || "",
          x: storefrontData.metadata?.x || "",
          latitude: storefrontData.metadata?.latitude || 0,
          longitude: storefrontData.metadata?.longitude || 0,
          country: storefrontData.metadata?.country || "NG",
          brand_color: storefrontData.metadata?.brand_color || savedBrandColor,
          storefront_announcement: storefrontData.metadata?.storefront_announcement || savedAnnouncement,
          storefront_about_us: storefrontData.metadata?.storefront_about_us || "",
          storefront_contact_us: storefrontData.metadata?.storefront_contact_us || "",
          storefront_terms_of_use: storefrontData.metadata?.storefront_terms_of_use || "",
          storefront_return_policy: storefrontData.metadata?.storefront_return_policy || "",
          storefront_carousel_slides: storefrontData.carouselSlides || [],
        },
        // Forward banner style + multi-image list to the backend
        banner_style: storefrontData.banner_style,
        banner_images: storefrontData.banner_images || [],
      };

      const response = await fetch('/api/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Failed to save changes');
      setIsEditingStorefront(false);
      toast.dismiss();
      toast.success('Changes saved successfully!');
    } catch (error) {
      console.error('❌ Error saving storefront:', error);
      toast.dismiss();
      toast.error(error instanceof Error ? error.message : 'Failed to save changes');
    }
  };

  const handleEditAppearance = () => setIsEditingAppearance(true);
  const handleSaveAppearance = async () => {
    if (isSavingAppearance) return;
    const announcement = storefrontData.metadata?.storefront_announcement || savedAnnouncement;
    if (announcement.enabled && !announcement.message.trim()) {
      toast.error("Add announcement text or turn the strip off before saving.");
      return;
    }
    setIsSavingAppearance(true);
    try {
      const brandColor = storefrontData.metadata?.brand_color || savedBrandColor;
      const requestBody = {
        metadata: {
          ...storefrontData.metadata,
          owner_name: storefrontData.metadata?.owner_name || "Store Owner",
          address: storefrontData.metadata?.address || "",
          address_line_2: storefrontData.metadata?.address_line_2 || "",
          city: storefrontData.metadata?.city || storefrontData.location || "Lagos",
          state: storefrontData.metadata?.state || "Lagos",
          post_code: storefrontData.metadata?.post_code || "",
          phone: formatInternationalPhone(storefrontData.whatsappNumber, storefrontData.countryCode),
          email: storefrontData.metadata?.email || "",
          instagram: storefrontData.metadata?.instagram || "",
          facebook: storefrontData.metadata?.facebook || "",
          twitter: storefrontData.metadata?.twitter || "",
          x: storefrontData.metadata?.x || "",
          latitude: storefrontData.metadata?.latitude || 0,
          longitude: storefrontData.metadata?.longitude || 0,
          country: storefrontData.metadata?.country || "NG",
          brand_color: brandColor,
          storefront_announcement: announcement,
        }
      };
      toast.loading('Saving storefront appearance...');
      const response = await fetch('/api/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Failed to save storefront appearance');

      setIsEditingAppearance(false);
      toast.dismiss();
      toast.success('Storefront appearance saved.');
      setSavedBrandColor(brandColor);
      setSavedAnnouncement(announcement);
      setStorefrontData(prev => ({ ...prev, metadata: { ...prev.metadata, brand_color: brandColor, storefront_announcement: announcement } }));
    } catch (error) {
      console.error('Error saving storefront appearance:', error);
      toast.dismiss();
      toast.error(error instanceof Error ? error.message : 'Failed to save storefront appearance');
    } finally {
      setIsSavingAppearance(false);
    }
  };

  const handleCancelAppearance = () => {
    setStorefrontData((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        brand_color: savedBrandColor,
        storefront_announcement: savedAnnouncement,
      },
    }));
    setIsEditingAppearance(false);
  };

  const updateBrandColor = (key: keyof BrandColor, value: string) => {
    setStorefrontData((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        brand_color: {
          ...(prev.metadata?.brand_color || savedBrandColor),
          [key]: value,
        },
      },
    }));
  };

  const updateAnnouncement = (key: keyof StorefrontAnnouncement, value: string | boolean) => {
    setStorefrontData((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        storefront_announcement: {
          ...(prev.metadata?.storefront_announcement || savedAnnouncement),
          [key]: value,
        },
      },
    }));
  };

  const moveBannerImage = (index: number, direction: -1 | 1) => {
    const images = [...(storefrontData.banner_images || [])];
    const slides = [...(storefrontData.carouselSlides || [])];
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];
    if (slides.length === images.length) [slides[index], slides[target]] = [slides[target], slides[index]];
    setStorefrontData((prev) => ({ ...prev, banner_images: images, carouselSlides: slides }));
  };

  const removeBannerImage = (index: number) => {
    setStorefrontData((prev) => {
      const bannerImages = (prev.banner_images || []).filter((_, imageIndex) => imageIndex !== index);
      const carouselSlides = (prev.carouselSlides || []).filter((_, imageIndex) => imageIndex !== index);
      return {
        ...prev,
        banner_images: bannerImages,
        carouselSlides,
        ...(bannerImages.length === 0 && prev.banner_style === "carousel"
          ? { banner_style: "portrait" as const }
          : {}),
      };
    });
  };

  const updateCarouselSlide = (index: number, field: "title" | "description", value: string) => {
    setStorefrontData((prev) => {
      const slides = (prev.banner_images || []).map((image, slideIndex) => ({
        image,
        title: prev.carouselSlides?.[slideIndex]?.title || "",
        description: prev.carouselSlides?.[slideIndex]?.description || "",
      }));
      slides[index] = { ...slides[index], [field]: value };
      return { ...prev, carouselSlides: slides };
    });
  };

  const handleEditDeliveryMethod = () => setIsEditingDeliveryMethod(true);

  const handleCancelDeliveryMethod = () => {
    setIsEditingDeliveryMethod(false);
    const enabledModes = storefrontData.enabled_fulfillment_modes || [];
    setDeliveryMethods({
      pickup: enabledModes.includes('pickup'),
      sendbox: enabledModes.includes('sendbox'),
      vendor: enabledModes.includes('vendor'),
      gig: enabledModes.includes('gig'),
      relay: isFoodVendor && enabledModes.includes('relay'),
    });
  };

  const handleDeliveryMethodChange = (method: 'pickup' | 'sendbox' | 'vendor' | 'gig' | 'relay') => {
    if (method === 'relay' && !isFoodVendor) return;
    setDeliveryMethods(prev => {
      const newState = { ...prev };
      if (method === 'sendbox' && !prev.sendbox) {
        newState.sendbox = true;
        newState.vendor = false;
      } else if (method === 'vendor' && !prev.vendor) {
        newState.vendor = true;
        newState.sendbox = false;
      } else {
        newState[method] = !prev[method];
      }
      return newState;
    });
  };

  const handleSaveDeliveryMethod = async () => {
    if (isSavingDeliveryMethod) return;

    // ── Validation differs by business type ────────────────────────────────
    if (isFoodVendor) {
      if (!deliveryMethods.pickup && !deliveryMethods.relay && !deliveryMethods.vendor) {
        toast.error('Please select at least one delivery method');
        return;
      }
    } else {
      if (!deliveryMethods.pickup && !deliveryMethods.sendbox && !deliveryMethods.vendor) {
        toast.error('Please select at least one delivery method');
        return;
      }
    }

    setIsSavingDeliveryMethod(true);
    try {
      const enabledModes: string[] = [];
      if (deliveryMethods.pickup) enabledModes.push('pickup');
      if (deliveryMethods.sendbox) enabledModes.push('sendbox');
      if (deliveryMethods.vendor) enabledModes.push('vendor');
      if (deliveryMethods.gig) enabledModes.push('gig');
      if (isFoodVendor && deliveryMethods.relay) enabledModes.push('relay');

      toast.loading('Updating delivery methods...');
      const response = await fetch('/api/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled_fulfillment_modes: enabledModes }),
      });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Failed to update delivery methods');

      setIsEditingDeliveryMethod(false);
      toast.dismiss();
      toast.success('Delivery methods updated successfully!');
      setStorefrontData(prev => ({ ...prev, enabled_fulfillment_modes: enabledModes }));
      console.log('✅ Delivery methods updated:', enabledModes);
    } catch (error) {
      console.error('❌ Error updating delivery methods:', error);
      toast.dismiss();
      toast.error(error instanceof Error ? error.message : 'Failed to update delivery methods');
    } finally {
      setIsSavingDeliveryMethod(false);
    }
  };

  const handleEditPaymentMethod = () => setIsEditingPaymentMethod(true);

  const handleCancelPaymentMethod = () => {
    setIsEditingPaymentMethod(false);
    setPaymentMethods({
      paystack: true,
      klump: savedPaymentMethods.some((method) => method.provider === "klump"),
      crypto: savedPaymentMethods.some((method) => isCryptoProvider(method.provider)),
    });
    setSelectedKuvarpayBankCode("");
    setKuvarpayAccountNumber("");
  };

  const handlePaymentMethodChange = (method: PaymentMethodKey) => {
    if (method === "paystack") return;
    setPaymentMethods((current) => ({ ...current, [method]: !current[method] }));
  };

  const handleSavePaymentMethod = async () => {
    if (isSavingPaymentMethod) return;

    const storeId = getCookieValue("store_id");
    if (!storeId) {
      toast.error("Store ID not found. Please login again.");
      return;
    }

    if (paymentMethods.crypto && (!selectedKuvarpayBankCode || !kuvarpayAccountNumber)) {
      toast.error("Select a bank and enter an account number before saving crypto.");
      return;
    }

    setIsSavingPaymentMethod(true);
    try {
      const currentProviders = new Set(savedPaymentMethods.map((method) => method.provider));
      const providersToAdd: Array<{ provider: string; bank_code?: string; account_number?: string }> = [];

      if (paymentMethods.klump && !currentProviders.has("klump")) {
        providersToAdd.push({ provider: "klump" });
      }

      if (
        paymentMethods.crypto &&
        !savedPaymentMethods.some((method) => isCryptoProvider(method.provider))
      ) {
        providersToAdd.push({
          provider: "kuvarpay",
          bank_code: selectedKuvarpayBankCode,
          account_number: kuvarpayAccountNumber,
        });
      }

      if (providersToAdd.length === 0) {
        setIsEditingPaymentMethod(false);
        toast.success("Payment methods updated successfully!");
        return;
      }

      for (const method of providersToAdd) {
        const response = await fetch(`/api/payments/store/${storeId}/add-method`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(method),
        });
        const result = await parseApiResponse(response);

        if (!response.ok) {
          throw new Error(result.message || `Failed to add ${method.provider}`);
        }
      }

      await loadPaymentMethods(storeId);
      setIsEditingPaymentMethod(false);
      toast.success("Payment methods updated successfully!");
    } catch (error) {
      console.error("Error saving payment methods:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update payment methods");
    } finally {
      setIsSavingPaymentMethod(false);
    }
  };

  const handleInputChange = (field: keyof StoreDetails, value: string) => {
    setStorefrontData((prev) => ({ ...prev, [field]: value }));
  };

  const handleMetadataChange = (field: keyof StoreMetadata, value: string) => {
    setStorefrontData((prev) => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        [field]: value,
      },
    }));
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard!');
  };

  const handleVisitStorefront = () => {
    if (storefrontUrl) {
      let fullUrl = storefrontUrl;
      if (!storefrontUrl.startsWith('http')) fullUrl = `https://${storefrontUrl}`;
      fullUrl = fullUrl.replace(/%3A/g, ':').replace(/%2F/g, '/');
      window.open(fullUrl, '_blank', 'noopener,noreferrer');
    } else {
      const fallbackUrl = storefrontData.customUrl.startsWith('http')
        ? storefrontData.customUrl
        : `https://${storefrontData.customUrl}`;
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const copyStorefrontUrl = () => {
    let urlToCopy = storefrontUrl || storefrontData.customUrl;
    urlToCopy = urlToCopy.replace(/%3A/g, ':').replace(/%2F/g, '/');
    copyToClipboard(urlToCopy);
  };

  if (isLoading) {
    return (
      <div className="w-full space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="w-20 h-20 rounded-lg" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-10 w-40" />
          </div>
        </div>
        <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
          <CardContent>
            <div className="space-y-6 pt-6">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-20" />
              </div>
              <Skeleton className="w-20 h-20 rounded-lg" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-11 w-full" /></div>
                <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-11 w-full" /></div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Avatar className="w-20 h-20 rounded-lg">
            <AvatarImage src={storefrontData.logo || "/placeholder-store.jpg"} alt="Store Logo" className="object-cover" />
            <AvatarFallback>{storefrontData.storeName ? storefrontData.storeName.substring(0, 2).toUpperCase() : 'ST'}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <h3 className="font-medium">{storefrontData.storeName || "Store Name"}</h3>
            <span className="text-xs">{storefrontData.storeType || "Store Type"}</span>
          </div>
        </div>
        <div className="flex gap-2 items-center">
          <Button variant={"outline"}><QrIcon /> <span className="hidden sm:inline">View QR Banner</span></Button>
          <Button variant={"outline"} onClick={handleVisitStorefront}><span className="hidden sm:inline">Visit Storefront</span> <LinkIcon /></Button>
        </div>
      </div>

      {/* Ticket stores manage an event storefront profile, not a retail catalog. */}
      <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
        <CardContent>
          <div className="space-y-6 pt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">{isTicketVendor ? "Event storefront profile" : "Storefront Setup"}</h2>
              {!isEditingStorefront ? (
                <Button onClick={handleEditStorefront} variant="outline" size="sm" className="dark:bg-background">
                  <span className="hidden sm:inline mr-2">Edit</span><EditIcon />
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button onClick={handleCancelStorefront} variant="outline" size="sm">Cancel</Button>
                  <Button onClick={handleSaveStorefront} variant="default" size="sm">
                    <SaveIcon /><span className="hidden sm:inline ml-2">Save Changes</span>
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar className="w-20 h-20 rounded-lg">
                  <AvatarImage src={storefrontData.logo || "/placeholder-store.jpg"} alt="Store Logo" className="object-cover" />
                  <AvatarFallback>{storefrontData.storeName ? storefrontData.storeName.substring(0, 2).toUpperCase() : 'ST'}</AvatarFallback>
                </Avatar>
                {isEditingStorefront && (
                  <>
                    <input type="file" ref={fileInputRef} onChange={handleLogoUpload} accept="image/*" className="hidden" />
                    <button
                      className="absolute bottom-0 right-0 w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white hover:bg-primary/90 transition-colors"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingLogo}
                    >
                      {isUploadingLogo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="storeName" className="text-xs">{isTicketVendor ? "Organizer / storefront name *" : "Store Name *"}</Label>
                <Input id="storeName" value={storefrontData.storeName} onChange={(e) => handleInputChange("storeName", e.target.value)} disabled={!isEditingStorefront} className="dark:bg-background" placeholder={isTicketVendor ? "Enter organizer name" : "Enter store name"} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="whatsapp" className="text-xs">Vendor WhatsApp Business Number</Label>
                <Input
                  id="whatsapp"
                  value={`${storefrontData.countryCode} ${storefrontData.whatsappNumber}`.trim()}
                  disabled
                  className="dark:bg-background"
                  aria-describedby="whatsapp-source-note"
                />
                <p id="whatsapp-source-note" className="text-xs text-muted-foreground">This uses the phone number on the vendor account and appears as the store contact number.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="location" className="text-xs">{isTicketVendor ? "Organizer city *" : "Main store city *"}</Label>
                <Input id="location" value={storefrontData.location} onChange={(event) => handleInputChange("location", event.target.value)} disabled={!isEditingStorefront} className="dark:bg-background" placeholder="e.g. Lagos" />
                <p className="text-xs text-muted-foreground">{isTicketVendor ? "Shown on your public ticket storefront. Set each event venue in its event details." : "This is the city shown on your store profile. Add other branches under Logistics settings."}</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio" className="text-xs">Bio *</Label>
              <Textarea id="bio" value={storefrontData.bio} onChange={(e) => handleInputChange("bio", e.target.value)} disabled={!isEditingStorefront} className="min-h-[100px] dark:bg-background resize-none" maxLength={500} placeholder={isTicketVendor ? "Describe your events and what attendees can expect..." : "Tell customers about your store..."} />
              <div className="text-right text-xs text-muted-foreground">{storefrontData.bio.length}/500</div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="aboutUs" className="text-xs">About Us</Label>
              <Textarea
                id="aboutUs"
                value={storefrontData.metadata?.storefront_about_us || ""}
                onChange={(event) => handleMetadataChange("storefront_about_us", event.target.value)}
                disabled={!isEditingStorefront}
                className="min-h-[140px] resize-y dark:bg-background"
                maxLength={3000}
                placeholder={isTicketVendor ? "Tell attendees about the organizer and the events you host." : "Tell customers about your brand, story, and what makes your store special."}
              />
              <p className="text-right text-xs text-muted-foreground">{(storefrontData.metadata?.storefront_about_us || "").length}/3000</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="contactPageMessage" className="text-xs">Contact page message</Label>
              <Textarea
                id="contactPageMessage"
                value={storefrontData.metadata?.storefront_contact_us || ""}
                onChange={(event) => handleMetadataChange("storefront_contact_us", event.target.value)}
                disabled={!isEditingStorefront}
                className="min-h-[120px] resize-y dark:bg-background"
                maxLength={3000}
                placeholder="Add a message customers should see when they visit your Contact Us page."
              />
              <p className="text-right text-xs text-muted-foreground">{(storefrontData.metadata?.storefront_contact_us || "").length}/3000</p>
            </div>

            <div className="space-y-5 rounded-2xl border border-[#F1F1F1] p-4 dark:border-[#252525]">
              <div>
                <h3 className="text-sm font-medium">Store policies</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  These vendor-provided policies appear on your public storefront. Swiftree customer terms remain separate.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="storeTerms" className="text-xs">Terms and Conditions</Label>
                <Textarea
                  id="storeTerms"
                  value={storefrontData.metadata?.storefront_terms_of_use || ""}
                  onChange={(event) => handleMetadataChange("storefront_terms_of_use", event.target.value)}
                  disabled={!isEditingStorefront}
                  className="min-h-[160px] resize-y dark:bg-background"
                  maxLength={10000}
                  placeholder="Add your store-specific terms, such as order changes, cancellations, and product conditions."
                />
                <p className="text-right text-xs text-muted-foreground">{(storefrontData.metadata?.storefront_terms_of_use || "").length}/10000</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="storeReturnPolicy" className="text-xs">Returns and Refunds</Label>
                <Textarea
                  id="storeReturnPolicy"
                  value={storefrontData.metadata?.storefront_return_policy || ""}
                  onChange={(event) => handleMetadataChange("storefront_return_policy", event.target.value)}
                  disabled={!isEditingStorefront}
                  className="min-h-[140px] resize-y dark:bg-background"
                  maxLength={5000}
                  placeholder="Explain your return window, eligible items, and how customers should contact you."
                />
                <p className="text-right text-xs text-muted-foreground">{(storefrontData.metadata?.storefront_return_policy || "").length}/5000</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#F1F1F1] p-4 dark:border-[#252525]">
              <div className="mb-4">
                <h3 className="text-sm font-medium">Contact and social links</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  These details appear on the storefront footer and contact page.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="storeEmail" className="text-xs">Contact Email</Label>
                  <Input
                    id="storeEmail"
                    type="email"
                    value={storefrontData.metadata?.email || ""}
                    onChange={(e) => handleMetadataChange("email", e.target.value)}
                    disabled={!isEditingStorefront}
                    className="dark:bg-background"
                    placeholder="orders@yourstore.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="instagram" className="text-xs">Instagram URL</Label>
                  <Input
                    id="instagram"
                    value={storefrontData.metadata?.instagram || ""}
                    onChange={(e) => handleMetadataChange("instagram", e.target.value)}
                    disabled={!isEditingStorefront}
                    className="dark:bg-background"
                    placeholder="https://instagram.com/yourstore"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="facebook" className="text-xs">Facebook URL</Label>
                  <Input
                    id="facebook"
                    value={storefrontData.metadata?.facebook || ""}
                    onChange={(e) => handleMetadataChange("facebook", e.target.value)}
                    disabled={!isEditingStorefront}
                    className="dark:bg-background"
                    placeholder="https://facebook.com/yourstore"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="twitter" className="text-xs">X / Twitter URL</Label>
                  <Input
                    id="twitter"
                    value={storefrontData.metadata?.x || storefrontData.metadata?.twitter || ""}
                    onChange={(e) => {
                      handleMetadataChange("x", e.target.value);
                      handleMetadataChange("twitter", e.target.value);
                    }}
                    disabled={!isEditingStorefront}
                    className="dark:bg-background"
                    placeholder="https://x.com/yourstore"
                  />
                </div>
              </div>
            </div>

            {/* Store Banner — portrait fallback */}
            <div className="space-y-2">
              <Label htmlFor="banner" className="text-xs">{isTicketVendor ? "Ticket storefront banner" : "Store Banner"}</Label>
              <input type="file" ref={bannerInputRef} onChange={handleBannerUpload} accept="image/jpeg,image/jpg,image/png,image/webp" className="hidden" />
              <div className="border-1 border-dashed border-primary rounded-2xl p-8 text-center cursor-pointer hover:bg-primary/5 transition-colors" onClick={() => isEditingStorefront && bannerInputRef.current?.click()}>
                {isUploadingBanner ? (
                  <div className="flex flex-col items-center gap-2"><Loader2 className="w-8 h-8 animate-spin text-primary" /><p className="text-sm font-medium">Uploading banner...</p></div>
                ) : storefrontData.banner ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-20 h-12 bg-cover bg-center rounded-md border" style={{ backgroundImage: `url(${storefrontData.banner})` }} />
                    <p className="text-sm font-medium">Banner uploaded</p>
                    <p className="text-xs text-muted-foreground">Click to change banner</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <ImageIcon className="w-8 h-8 text-primary" />
                    <p className="text-sm font-medium">{isEditingStorefront ? (isTicketVendor ? 'Upload ticket storefront banner' : 'Upload store banner') : 'No banner uploaded'}</p>
                    <p className="text-xs text-muted-foreground">{isEditingStorefront ? 'Max 10MB, JPEG, PNG, WebP' : 'Edit to upload banner'}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Storefront/Banner style selector */}
            <div className="space-y-2">
              <Label className="text-xs">{isTicketVendor ? "Ticket storefront banner style" : "Storefront / Banner style"}</Label>
              <Select
                value={storefrontData.banner_style || "portrait"}
                onValueChange={(value) => handleInputChange("banner_style", value)}
                disabled={!isEditingStorefront}
              >
                <SelectTrigger className="dark:bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="portrait">Portrait (single banner)</SelectItem>
                  <SelectItem value="carousel">Carousel (multi-image, auto-sliding)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {storefrontData.banner_style === "carousel"
                  ? "Upload multiple banner images — the carousel will slide through them automatically."
                  : "A single portrait banner is shown. Use multi-image upload for the carousel."}
              </p>
            </div>

            {/* Multi-banner upload for carousel */}
            <div className="space-y-2">
              <Label htmlFor="banner-images" className="text-xs">{isTicketVendor ? "Event storefront carousel images" : "Banner Images (multi-image)"}</Label>
              <input
                type="file"
                ref={bannerImagesInputRef}
                onChange={handleBannerImagesUpload}
                accept="image/jpeg,image/jpg,image/png,image/webp"
                multiple
                className="hidden"
              />
              <div className="border-1 border-dashed border-primary rounded-2xl p-8 text-center cursor-pointer hover:bg-primary/5 transition-colors" onClick={() => isEditingStorefront && bannerImagesInputRef.current?.click()}>
                {isUploadingBannerImages ? (
                  <div className="flex flex-col items-center gap-2"><Loader2 className="w-8 h-8 animate-spin text-primary" /><p className="text-sm font-medium">Uploading banner images...</p></div>
                ) : storefrontData.banner_images && storefrontData.banner_images.length > 0 ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="grid w-40 h-16 grid-cols-3 gap-2 rounded-md border overflow-hidden">
                      {storefrontData.banner_images.slice(0, 3).map((img, i) => (
                        <div key={`${img}-${i}`} className="bg-cover bg-center" style={{ backgroundImage: `url(${img})` }} />
                      ))}
                    </div>
                    <p className="text-sm font-medium">{storefrontData.banner_images.length} banner images</p>
                    <p className="text-xs text-muted-foreground">Select more images to add slides. You can reorder or remove slides below.</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <ImageIcon className="w-8 h-8 text-primary" />
                    <p className="text-sm font-medium">{isEditingStorefront ? 'Upload banner images' : 'No banner images uploaded'}</p>
                    <p className="text-xs text-muted-foreground">{isEditingStorefront ? 'JPEG, PNG, WebP — used for the carousel' : 'Edit to upload multi-image banner'}</p>
                  </div>
                )}
              </div>
              {storefrontData.banner_images && storefrontData.banner_images.length > 0 && (
                <div className="space-y-2">
                  {storefrontData.banner_images.map((image, index) => (
                    <div key={`${image}-${index}`} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] gap-3 rounded-lg border p-3">
                      <div className="h-14 w-20 rounded bg-cover bg-center" style={{ backgroundImage: `url(${image})` }} />
                      <div className="space-y-2">
                        <Input value={storefrontData.carouselSlides?.[index]?.title || ""} onChange={(event) => updateCarouselSlide(index, "title", event.target.value)} disabled={!isEditingStorefront} placeholder={`Slide ${index + 1} title (optional)`} maxLength={100} />
                        <Textarea value={storefrontData.carouselSlides?.[index]?.description || ""} onChange={(event) => updateCarouselSlide(index, "description", event.target.value)} disabled={!isEditingStorefront} placeholder="Slide description (optional)" maxLength={240} className="min-h-[64px] resize-y" />
                      </div>
                      <div className="flex flex-col">
                        <Button type="button" variant="ghost" size="icon" title="Move banner up" aria-label="Move banner up" disabled={!isEditingStorefront || index === 0} onClick={() => moveBannerImage(index, -1)}><ArrowUp className="h-4 w-4" /></Button>
                        <Button type="button" variant="ghost" size="icon" title="Move banner down" aria-label="Move banner down" disabled={!isEditingStorefront || index === storefrontData.banner_images!.length - 1} onClick={() => moveBannerImage(index, 1)}><ArrowDown className="h-4 w-4" /></Button>
                        <Button type="button" variant="ghost" size="icon" title="Remove banner" aria-label="Remove banner" disabled={!isEditingStorefront} onClick={() => removeBannerImage(index)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="customUrl" className="text-xs">{isTicketVendor ? "Public ticket storefront URL" : "Custom Storefront URL *"}</Label>
              <div className="flex flex-col md:flex-row gap-2">
                <div className="flex items-center gap-2 flex-1 px-2 py-1.5 border rounded-md dark:bg-background overflow-auto">
                  <ExternalLink className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">{storefrontUrl || storefrontData.customUrl}</span>
                </div>
                <Button variant="outline" size="sm" onClick={copyStorefrontUrl} className="dark:bg-background">
                  <span className="hidden sm:inline">Copy Link </span><Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="botUrl" className="text-xs">Custom WhatsApp Bot URL *</Label>
              <div className="flex flex-col md:flex-row gap-2">
                <div className="flex items-center gap-2 flex-1 px-2 py-1.5 border rounded-md dark:bg-background overflow-auto">
                  <ExternalLink className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">{storefrontData.botUrl || "No bot URL available"}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => copyToClipboard(storefrontData.botUrl)} className="dark:bg-background" disabled={!storefrontData.botUrl}>
                  <span className="hidden sm:inline">Copy Link </span><Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="webchatUrl" className="text-xs">Web Chat URL *</Label>
              <div className="flex flex-col md:flex-row gap-2">
                <div className="flex items-center gap-2 flex-1 px-2 py-1.5 border rounded-md dark:bg-background overflow-auto">
                  <ExternalLink className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">{webchatUrl || "No web chat URL available"}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => copyToClipboard(webchatUrl)} className="dark:bg-background" disabled={!webchatUrl}>
                  <span className="hidden sm:inline">Copy Link </span><Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="linkinbioUrl" className="text-xs">Link-in-Bio URL *</Label>
              <div className="flex flex-col md:flex-row gap-2">
                <div className="flex items-center gap-2 flex-1 px-2 py-1.5 border rounded-md dark:bg-background overflow-auto">
                  <ExternalLink className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm">{linkinbioUrl || "No link-in-bio URL available"}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => copyToClipboard(linkinbioUrl)} className="dark:bg-background" disabled={!linkinbioUrl}>
                  <span className="hidden sm:inline">Copy Link </span><Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
        <CardContent className="flex items-center justify-between gap-4 py-5">
          <div>
            <h3 className="text-sm font-medium">{isTicketVendor ? "Ticket storefront sales" : "Store status"}</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {isStoreManuallyClosed
                ? isTicketVendor
                  ? "Ticket purchases are paused on your public storefront until you reopen sales."
                  : "Your storefront is closed to customers until you reopen it."
                : isTicketVendor
                  ? "Ticket purchases are available. Pause public sales temporarily without unpublishing events."
                  : "Your storefront is open. Close it temporarily without changing your business hours."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-xs font-medium">{isStoreManuallyClosed ? "Closed" : "Open"}</span>
            <Switch
              checked={isStoreManuallyClosed}
              onCheckedChange={(closed) => void updateStoreClosure(closed)}
              disabled={isUpdatingStoreStatus || isLoading}
              aria-label="Manually close or reopen storefront"
            />
          </div>
        </CardContent>
      </Card>

      {/* Availability Setup */}
      {!isTicketVendor && <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
        <CardContent>
          <div className="space-y-5 pt-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Availability Setup</h3>
              <Switch
                checked={availabilityEnabled}
                onCheckedChange={setAvailabilityEnabled}
                aria-label="Enable availability schedule"
              />
            </div>

            {availabilityEnabled && (
              <div className="border-t pt-5">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <h4 className="text-sm font-medium">Opening and Closing time</h4>
                  <button
                    type="button"
                    onClick={resetAvailability}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Use default
                  </button>
                </div>

                <div className="divide-y">
                  {availability.map((item, index) => (
                    <div
                      key={item.day}
                      className="grid gap-3 py-3 md:grid-cols-[112px_minmax(0,1fr)] md:items-center"
                    >
                      <div className="flex items-center gap-3">
                        <Switch
                          checked={item.enabled}
                          onCheckedChange={(checked) =>
                            updateAvailabilityDay(index, "enabled", checked)
                          }
                          aria-label={`${item.enabled ? "Disable" : "Enable"} ${item.day}`}
                          className="h-4 w-7 [&_[data-slot=switch-thumb]]:size-3.5"
                        />
                        <span className="text-xs font-medium">{item.day}</span>
                      </div>

                      <div
                        className={`flex flex-wrap items-center gap-2 transition-opacity ${
                          item.enabled ? "opacity-100" : "pointer-events-none opacity-40"
                        }`}
                      >
                        <div className="flex items-center rounded-md border bg-background">
                          <select
                            value={item.openingHour}
                            onChange={(event) =>
                              updateAvailabilityDay(index, "openingHour", event.target.value)
                            }
                            aria-label={`${item.day} opening hour`}
                            className="h-8 w-12 appearance-none bg-transparent px-2 text-center text-xs outline-none"
                          >
                            {hours.map((hour) => (
                              <option key={hour} value={hour}>{hour}</option>
                            ))}
                          </select>
                          <span className="text-xs text-muted-foreground">:</span>
                          <select
                            value={item.openingMinute}
                            onChange={(event) =>
                              updateAvailabilityDay(index, "openingMinute", event.target.value)
                            }
                            aria-label={`${item.day} opening minute`}
                            className="h-8 w-12 appearance-none bg-transparent px-2 text-center text-xs outline-none"
                          >
                            {minutes.map((minute) => (
                              <option key={minute} value={minute}>{minute}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex overflow-hidden rounded-md border bg-background">
                          {(["AM", "PM"] as const).map((period) => (
                            <button
                              key={period}
                              type="button"
                              onClick={() =>
                                updateAvailabilityDay(index, "openingPeriod", period)
                              }
                              className={`h-8 px-2 text-[11px] transition-colors ${
                                item.openingPeriod === period
                                  ? "bg-muted font-medium text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {period}
                            </button>
                          ))}
                        </div>

                        <span className="px-1 text-xs text-muted-foreground">to</span>

                        <div className="flex items-center rounded-md border bg-background">
                          <select
                            value={item.closingHour}
                            onChange={(event) =>
                              updateAvailabilityDay(index, "closingHour", event.target.value)
                            }
                            aria-label={`${item.day} closing hour`}
                            className="h-8 w-12 appearance-none bg-transparent px-2 text-center text-xs outline-none"
                          >
                            {hours.map((hour) => (
                              <option key={hour} value={hour}>{hour}</option>
                            ))}
                          </select>
                          <span className="text-xs text-muted-foreground">:</span>
                          <select
                            value={item.closingMinute}
                            onChange={(event) =>
                              updateAvailabilityDay(index, "closingMinute", event.target.value)
                            }
                            aria-label={`${item.day} closing minute`}
                            className="h-8 w-12 appearance-none bg-transparent px-2 text-center text-xs outline-none"
                          >
                            {minutes.map((minute) => (
                              <option key={minute} value={minute}>{minute}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex overflow-hidden rounded-md border bg-background">
                          {(["AM", "PM"] as const).map((period) => (
                            <button
                              key={period}
                              type="button"
                              onClick={() =>
                                updateAvailabilityDay(index, "closingPeriod", period)
                              }
                              className={`h-8 px-2 text-[11px] transition-colors ${
                                item.closingPeriod === period
                                  ? "bg-muted font-medium text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {period}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={saveAvailability}
                  disabled={isSavingAvailability}
                  className="mt-4"
                >
                  {isSavingAvailability && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  {isSavingAvailability ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>}

      {/* Storefront appearance is separate from the vendor dashboard theme. */}
      <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
        <CardContent>
          <div className="space-y-4 pt-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium">Storefront appearance</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isTicketVendor
                    ? "Customize the colors and announcement attendees see on your public ticket storefront."
                    : "Customize the colors and announcement customers see in your store."}
                </p>
              </div>
              {!isEditingAppearance ? (
                <Button onClick={handleEditAppearance} variant="outline" size="sm" className="dark:bg-background">
                  <span className="hidden sm:inline mr-2">Edit</span><EditIcon />
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button onClick={handleCancelAppearance} variant="outline" size="sm">Cancel</Button>
                  <Button onClick={handleSaveAppearance} variant="default" size="sm" disabled={isSavingAppearance}>
                    {isSavingAppearance ? <Loader2 className="w-4 h-4 animate-spin" /> : <><SaveIcon /><span className="hidden sm:inline ml-2">Save appearance</span></>}
                  </Button>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {([
                ["primary", "Button color", "Primary storefront buttons and accents"],
                ["secondary", "Secondary", "Highlights and active states"],
                ["accent", "Soft accent", "Subtle backgrounds"],
                ["text", "Text color", "Default storefront text"],
              ] as const).map(([key, label, description]) => {
                const value = storefrontData.metadata?.brand_color?.[key] || savedBrandColor[key];
                return (
                  <label key={key} className="flex items-center gap-3 rounded-lg border p-3">
                    <input
                      type="color"
                      value={value}
                      onChange={(event) => updateBrandColor(key, event.target.value.toUpperCase())}
                      disabled={!isEditingAppearance}
                      aria-label={`${label} color`}
                      className="h-10 w-10 cursor-pointer rounded border-0 bg-transparent p-0 disabled:cursor-not-allowed"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="block text-xs text-muted-foreground">{description}</span>
                      <span className="mt-1 block font-sans text-xs uppercase">{value}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="space-y-3 rounded-lg border p-4">
              <div>
                <p className="text-sm font-medium">Footer image</p>
                <p className="mt-1 text-xs text-muted-foreground">This background is used across your storefront pages. It does not change your banner.</p>
              </div>
              <div
                className="h-28 rounded-md border bg-cover bg-center"
                style={{ backgroundImage: `url("${storefrontData.metadata?.storefront_footer_image || '/Banner.png'}")` }}
                role="img"
                aria-label="Footer background preview"
              />
              <input
                ref={footerImageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFooterImageUpload}
                disabled={!isEditingAppearance || isUploadingFooterImage}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isEditingAppearance || isUploadingFooterImage}
                onClick={() => footerImageInputRef.current?.click()}
              >
                {isUploadingFooterImage ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ImageIcon className="mr-2 size-4" />}
                {isUploadingFooterImage ? 'Uploading...' : 'Choose footer image'}
              </Button>
            </div>

            <div className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">Announcement strip</p>
                  <p className="mt-1 text-xs text-muted-foreground">A scrolling message at the top of your storefront.</p>
                </div>
                <Switch
                  checked={storefrontData.metadata?.storefront_announcement?.enabled || false}
                  onCheckedChange={(checked) => updateAnnouncement("enabled", checked)}
                  disabled={!isEditingAppearance}
                  aria-label="Enable announcement strip"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-[1fr_auto_auto]">
                <div className="space-y-2">
                  <Label htmlFor="announcement-message" className="text-xs">Message</Label>
                  <Input
                    id="announcement-message"
                    value={storefrontData.metadata?.storefront_announcement?.message || ""}
                    onChange={(event) => updateAnnouncement("message", event.target.value)}
                    maxLength={140}
                    disabled={!isEditingAppearance || !storefrontData.metadata?.storefront_announcement?.enabled}
                    placeholder="Free delivery on orders over ..."
                  />
                  <p className="text-right text-xs text-muted-foreground">{storefrontData.metadata?.storefront_announcement?.message?.length || 0}/140</p>
                </div>
                {([
                  ["background_color", "Strip color"],
                  ["text_color", "Text color"],
                ] as const).map(([key, label]) => {
                  const fallback = key === "background_color" ? savedBrandColor.primary : "#FFFFFF";
                  const value = storefrontData.metadata?.storefront_announcement?.[key] || fallback;
                  return (
                    <label key={key} className="flex items-center gap-2 rounded-md border px-3 py-2">
                      <input
                        type="color"
                        value={value}
                        onChange={(event) => updateAnnouncement(key, event.target.value.toUpperCase())}
                        disabled={!isEditingAppearance || !storefrontData.metadata?.storefront_announcement?.enabled}
                        aria-label={label}
                        className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent p-0 disabled:cursor-not-allowed"
                      />
                      <span className="text-xs">{label}</span>
                    </label>
                  );
                })}
              </div>
              <div
                className="overflow-hidden rounded-md py-2 text-xs font-semibold"
                style={{
                  backgroundColor: storefrontData.metadata?.storefront_announcement?.background_color || savedBrandColor.primary,
                  color: storefrontData.metadata?.storefront_announcement?.text_color || "#FFFFFF",
                }}
              >
                <div className="px-4 text-center">
                  {storefrontData.metadata?.storefront_announcement?.enabled
                    ? storefrontData.metadata?.storefront_announcement?.message || "Your announcement preview"
                    : "Announcement strip is off"}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <PaymentMethods />
      {!isTicketVendor && <LogisticsSettings />}
    </div>
  );
}

export default StorefrontComponent;
