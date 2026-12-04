"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Trash2, Upload, X } from "lucide-react";
import EditIcon from "@/components/svgIcons/Edit";
import SaveIcon from "@/components/svgIcons/SaveIcon";
import { Card, CardContent } from "@/components/ui/card";
import StoreIcon from "@/components/svgIcons/StoreIcon";
import Imag from "@/components/svgIcons/Image2";
import AddStoreModal from "./AddStoreModal";
import DeleteStoreModal from "./DeleteStoreModal";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface Store {
  id: string;
  name: string;
  type: string;
  whatsappNumber: string;
  bio: string;
  image: string | null;
}

interface GeoLocation {
  lat: number;
  lng: number;
}

interface GeocodeResult {
  formatted_address: string;
  geometry: { location: GeoLocation };
}

function AccountInformation() {
  const [storeId, setStoreId] = useState("");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isEditingBusiness, setIsEditingBusiness] = useState(false);
  const [showDeleteSection, setShowDeleteSection] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifyingNin, setIsVerifyingNin] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [isStaff, setIsStaff] = useState(false);
  const [kycCountry, setKycCountry] = useState("");
  const [cacCompanyType, setCacCompanyType] = useState("");
  const [verifiedCacCompanyType, setVerifiedCacCompanyType] = useState("");
  const [ninNumber, setNinNumber] = useState("");
  const [ninLast4, setNinLast4] = useState("");
  const [ninVerifiedAt, setNinVerifiedAt] = useState<string | null>(null);
  const [verifiedCac, setVerifiedCac] = useState("");
  const [cacRegisteredName, setCacRegisteredName] = useState("");
  const [cacVerifiedAt, setCacVerifiedAt] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    setIsStaff(document.cookie.split("; ").some((cookie) => cookie === "user_role=vendor_staff"));
  }, []);

  // Updated form data structure for API integration
  const [formData, setFormData] = useState({
    // Personal Info
    firstName: "",
    lastName: "",
    email: "",
    whatsappNumber: "",
    countryCode: "+234",

    // Store/Address Info for API
    owner_name: "",
    address: "",
    address_line_2: "",
    city: "",
    state: "",
    post_code: "",
    phone: "",
    country: "NG",

    cacNumber: "",
  });

  const [stores, setStores] = useState<Store[]>([]);

  const [isAddStoreModalOpen, setIsAddStoreModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [isEditStoreMode, setIsEditStoreMode] = useState(false);
  const [isDeleteStoreModalOpen, setIsDeleteStoreModalOpen] = useState(false);
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);

  // Fetch store data from API for profile section
  useEffect(() => {
    const fetchStoreData = async () => {
      try {
        setIsFetching(true);
        console.log('🔄 Starting to fetch store data for profile...');

        const response = await fetch('/api/store');

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || 'Failed to fetch store data');
        }

        const result = await response.json();

        console.log('📦 Profile - Full API response:', result);
        console.log('📦 Profile - Store details data:', result.data?.storeDetails);

        if (result.status === 'success' && result.data?.storeDetails) {
          const storeDetails = result.data.storeDetails;
          const metadata = storeDetails.metadata || {};
          setStoreId(storeDetails.id || "");
          setKycCountry(String(metadata.v2?.country || "").toUpperCase());
          if (storeDetails.id) {
            const kycResponse = await fetch(`/api/stores/${encodeURIComponent(storeDetails.id)}/kyc-status`, { cache: "no-store" });
            const kycResult = await kycResponse.json();
            if (kycResponse.ok && kycResult.status === "success") {
              const kyc = kycResult.data || {};
              setNinLast4(kyc.nin_last4 || "");
              setNinVerifiedAt(kyc.nin_verified_at || null);
              setCacRegisteredName(kyc.cac_registered_name || "");
              setCacVerifiedAt(kyc.cac_verified_at || null);
              setVerifiedCac(kyc.cac || "");
              setFormData((current) => ({ ...current, cacNumber: kyc.cac || "" }));
              setKycCountry(String(kyc.country || metadata.v2?.country || "").toUpperCase());
              if (kyc.cac_company_type) {
                setCacCompanyType(kyc.cac_company_type);
                setVerifiedCacCompanyType(kyc.cac_company_type);
              }
            }
          }

          console.log('🎯 Profile - Extracted store details:', {
            owner_name: metadata.owner_name,
            phone: metadata.phone,
            address: metadata.address,
            city: metadata.city,
            state: metadata.state,
            country: metadata.country,
            post_code: metadata.post_code,
            address_line_2: metadata.address_line_2
          });

          // Populate form data with API response
          setFormData(prev => ({
            ...prev,
            owner_name: metadata.owner_name || "",
            phone: metadata.phone || "",
            address: metadata.address || "",
            address_line_2: metadata.address_line_2 || "",
            city: metadata.city || "",
            state: metadata.state || "",
            post_code: metadata.post_code || "",
            country: metadata.country || "NG",
          }));

          console.log('✅ Profile data loaded successfully');
        } else {
          console.warn('⚠️ No store details found in response for profile');
        }
      } catch (error) {
        console.error('❌ Error fetching store data for profile:', error);
        toast.error(error instanceof Error ? error.message : 'Failed to load profile data');
      } finally {
        setIsFetching(false);
      }
    };

    fetchStoreData();
  }, []);

  // Geocoding function - EXACTLY as provided by backend dev
  async function geocode(address: string): Promise<GeocodeResult | null> {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${process.env.NEXT_PUBLIC_GOOGLE_API_KEY}`;

    console.log('🔍 Geocoding URL (key hidden):', url.replace(process.env.NEXT_PUBLIC_GOOGLE_API_KEY!, '***'));

    try {
      const res = await fetch(url);
      const data = await res.json();

      console.log('🔍 Geocoding API response status:', data.status);

      if (!data.results || !data.results.length) {
        console.error('❌ Geocoding: No results found');
        toast.error('Address not found. Please check the address.');
        return null;
      }

      const place = data.results[0];

      console.log('✅ Geocoding success - Location:', place.geometry.location);
      toast.success('Address validated successfully!');

      return {
        formatted_address: place.formatted_address,
        geometry: place.geometry,
      };
    } catch (error) {
      console.error("❌ Geocoding error:", error);
      toast.error('Failed to validate address. Please try again.');
      return null;
    }
  }

  const handleEditProfile = () => {
    setIsEditingProfile(true);
  };

  const handleCancelProfile = () => {
    setIsEditingProfile(false);
  };

  const handleSaveProfile = async () => {
    const requiredFields = ['owner_name', 'address', 'city', 'state', 'country'];
    const missingFields = requiredFields.filter(field => !formData[field as keyof typeof formData]?.toString().trim());
  
    if (missingFields.length > 0) {
      toast.error(`Please fill in all required fields: ${missingFields.join(', ')}`);
      return;
    }
  
    setIsLoading(true);
    const saveToast = toast.loading('Updating profile...');
  
    try {
      const updateData = {
        metadata: {
          owner_name: formData.owner_name.trim(),
          address: formData.address.trim(),
          address_line_2: formData.address_line_2?.trim() || '',
          city: formData.city.trim(),
          state: formData.state.trim(),
          post_code: formData.post_code?.trim() || '',
          phone: formData.phone?.trim() || '',
          country: formData.country.trim(),
        }
      };
  
      console.log('🔍 Sending update data to API:', updateData);
  
      const response = await fetch('/api/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      });
  
      const responseData = await response.json().catch(() => ({ error: 'Invalid JSON response' }));
  
      if (!response.ok) {
        throw new Error(responseData.error || `Server error: ${response.status}`);
      }
  
      toast.dismiss(saveToast);
      toast.success('Profile updated successfully!');
      setIsEditingProfile(false);
  
    } catch (error) {
      console.error('❌ Error updating store:', error);
      toast.dismiss(saveToast);
      toast.error(error instanceof Error ? error.message : 'Failed to update profile');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditBusiness = () => {
    setIsEditingBusiness(true);
  };

  const handleCancelBusiness = () => {
    setIsEditingBusiness(false);
    setFormData((current) => ({ ...current, cacNumber: verifiedCac }));
    setCacCompanyType(verifiedCacCompanyType);
  };

  const isCurrentCacVerified = Boolean(
    cacVerifiedAt &&
    formData.cacNumber.trim().toUpperCase() === verifiedCac &&
    cacCompanyType === verifiedCacCompanyType
  );

  const handleSaveBusiness = async () => {
    if (!formData.cacNumber.trim()) {
      toast.error('Please enter a CAC registration number');
      return;
    }
    if (!cacCompanyType) {
      toast.error('Select the CAC registration type');
      return;
    }

    if (!storeId) {
      toast.error('Store ID not found. Please refresh and try again');
      return;
    }
  
    setIsLoading(true);
    const saveToast = toast.loading('Verifying CAC registration...');
  
    try {
      const response = await fetch(`/api/stores/${encodeURIComponent(storeId)}/validate-cac`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cac: formData.cacNumber.trim(), company_type: cacCompanyType }),
      });
  
      const result = await response.json();
  
      if (!response.ok) {
        throw new Error(
          result.message || result.error || 'Failed to update business information'
        );
      }
  
      toast.dismiss(saveToast);
      toast.success(result.message || 'CAC registration verified successfully');
      setVerifiedCac(result.data?.cac || formData.cacNumber.trim());
      setFormData((current) => ({ ...current, cacNumber: result.data?.cac || current.cacNumber }));
      setVerifiedCacCompanyType(result.data?.company_type || cacCompanyType);
      setCacCompanyType(result.data?.company_type || cacCompanyType);
      setCacRegisteredName(result.data?.registered_name || '');
      setCacVerifiedAt(result.data?.verified_at || new Date().toISOString());
      setIsEditingBusiness(false);
  
    } catch (error) {
      console.error('❌ Error updating business info:', error);
      toast.dismiss(saveToast);
      toast.error(error instanceof Error ? error.message : 'Failed to update business information');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyNin = async () => {
    const nin = ninNumber.replace(/\D/g, '');
    if (!/^\d{11}$/.test(nin)) return toast.error('Enter an 11-digit NIN');
    if (!storeId) return toast.error('Store ID not found. Please refresh and try again');
    setIsVerifyingNin(true);
    const verifyToast = toast.loading('Verifying NIN...');
    try {
      const response = await fetch(`/api/stores/${encodeURIComponent(storeId)}/verify-nin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nin }),
      });
      const result = await response.json();
      if (!response.ok || result.status !== 'success') throw new Error(result.message || 'NIN verification failed');
      setNinLast4(result.data?.nin_last4 || nin.slice(-4));
      setNinVerifiedAt(result.data?.verified_at || new Date().toISOString());
      setNinNumber('');
      toast.dismiss(verifyToast);
      toast.success('NIN verified successfully');
    } catch (error) {
      toast.dismiss(verifyToast);
      toast.error(error instanceof Error ? error.message : 'NIN verification failed');
    } finally {
      setIsVerifyingNin(false);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditStore = (store: Store) => {
    setEditingStore(store);
    setIsEditStoreMode(true);
    setIsAddStoreModalOpen(true);
  };

  const handleAddStore = () => {
    setEditingStore(null);
    setIsEditStoreMode(false);
    setIsAddStoreModalOpen(true);
  };

  const handleCloseStoreModal = () => {
    setIsAddStoreModalOpen(false);
    setEditingStore(null);
    setIsEditStoreMode(false);
  };

  const handleOpenDeleteModal = (store: Store) => {
    setStoreToDelete(store);
    setIsDeleteStoreModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (storeToDelete) {
      setStores(stores.filter(store => store.id !== storeToDelete.id));
      setStoreToDelete(null);
      toast.success('Store deleted successfully');
    }
  };


  // Skeleton Loading State for Profile Section
  if (isFetching) {
    return (
      <div className="w-full space-y-6">
        {/* Profile Section Skeleton */}
        <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
          <CardContent>
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-20" />
              </div>

              <div className="flex items-center gap-4">
                <Skeleton className="w-20 h-20 rounded-full" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-11 w-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-11 w-full" />
                </div>
              </div>

              <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-11 w-full" />
                </div>
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-11 w-full" />
                </div>
              </div>

              <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-11 w-full" />
                </div>
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-11 w-full" />
                </div>
              </div>

              <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-11 w-full" />
                </div>
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-11 w-full" />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Other sections skeleton can be added here if needed */}
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Profile Section */}
      <Card className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
        <CardContent>
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Profile</h2>
              {!isEditingProfile ? (
                <Button
                  onClick={handleEditProfile}
                  variant="outline"
                  size="sm"
                  className="dark:bg-background"
                >
                  <span className="hidden sm:inline mr-2">Edit</span>
                  <EditIcon />
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button onClick={handleCancelProfile} variant="outline" size="sm">
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveProfile}
                    variant="default"
                    size="sm"
                    disabled={isLoading}
                  >
                    <SaveIcon />
                    <span className="hidden sm:inline ml-2">
                      {isLoading ? "Saving..." : "Save Changes"}
                    </span>
                  </Button>
                </div>
              )}
            </div>

            {/* Profile Picture */}
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar className="w-20 h-20">
                  <AvatarImage src="/placeholder-avatar.jpg" alt="Profile" />
                  <AvatarFallback>
                    {formData.owner_name ? formData.owner_name.substring(0, 2).toUpperCase() : 'CK'}
                  </AvatarFallback>
                </Avatar>
                {isEditingProfile && (
                  <button className="absolute bottom-0 right-0 w-6 h-6 bg-primary rounded-full flex items-center justify-center text-white">
                    <Camera className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Store Owner Name and Phone */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="owner_name" className="text-xs">
                  Store Owner Name *
                </Label>
                <Input
                  id="owner_name"
                  value={formData.owner_name}
                  onChange={(e) => handleInputChange("owner_name", e.target.value)}
                  disabled={!isEditingProfile}
                  className="dark:bg-background"
                  placeholder="Enter store owner name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-xs">
                  Business Phone *
                </Label>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => handleInputChange("phone", e.target.value)}
                  disabled={!isEditingProfile}
                  className="dark:bg-background"
                  placeholder="Enter business phone"
                />
              </div>
            </div>

            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="space-y-2 w-full">
                <Label htmlFor="country" className="text-xs">
                  Country *
                </Label>
                <Input
                  id="country"
                  value={formData.country}
                  onChange={(e) => handleInputChange("country", e.target.value)}
                  disabled={!isEditingProfile}
                  className="w-full dark:bg-background"
                  placeholder="Enter country"
                />
              </div>
              <div className="space-y-2 w-full">
                <Label htmlFor="state" className="text-xs">
                  State *
                </Label>
                <Input
                  id="state"
                  value={formData.state}
                  onChange={(e) => handleInputChange("state", e.target.value)}
                  disabled={!isEditingProfile}
                  className="w-full dark:bg-background"
                  placeholder="Enter state"
                />
              </div>
            </div>

            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="space-y-2 w-full">
                <Label htmlFor="city" className="text-xs">
                  City *
                </Label>
                <Input
                  id="city"
                  value={formData.city}
                  onChange={(e) => handleInputChange("city", e.target.value)}
                  disabled={!isEditingProfile}
                  className="w-full dark:bg-background"
                  placeholder="Enter city"
                />
              </div>
              <div className="space-y-2 w-full">
                <Label htmlFor="address" className="text-xs">
                  Address *
                </Label>
                <Input
                  id="address"
                  value={formData.address}
                  onChange={(e) => handleInputChange("address", e.target.value)}
                  disabled={!isEditingProfile}
                  className="w-full dark:bg-background"
                  placeholder="Enter full address"
                />
              </div>
            </div>

            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="space-y-2 w-full">
                <Label htmlFor="address_line_2" className="text-xs">
                  Address Line 2
                </Label>
                <Input
                  id="address_line_2"
                  value={formData.address_line_2}
                  onChange={(e) => handleInputChange("address_line_2", e.target.value)}
                  disabled={!isEditingProfile}
                  className="w-full dark:bg-background"
                  placeholder="Apartment, suite, unit, etc."
                />
              </div>
              <div className="space-y-2 w-full">
                <Label htmlFor="post_code" className="text-xs">
                  Post Code *
                </Label>
                <Input
                  id="post_code"
                  value={formData.post_code}
                  onChange={(e) => handleInputChange("post_code", e.target.value)}
                  disabled={!isEditingProfile}
                  className="w-full dark:bg-background"
                  placeholder="Enter post code"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card id="business-kyc" className="shadow-none border-[#F5F5F5] dark:border-[#1F1F1F]">
        <CardContent>
          {/* Business Information */}
          <div className="space-y-4 pt-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Business Information</h3>
              {!isEditingBusiness ? (
                <Button
                  onClick={handleEditBusiness}
                  variant="outline"
                  size="sm"
                >
                  <span className="hidden sm:inline mr-2">Edit</span>
                  <EditIcon />
                </Button>
              ) : (
                <Button onClick={handleCancelBusiness} variant="outline" size="sm">Cancel</Button>
              )}
            </div>

            {isStaff ? <p className="rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">Only the vendor account owner can manage identity verification.</p> : kycCountry === "NG" ? <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* CAC Number */}
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="cacNumber" className="text-xs">CAC / RC number</Label>
                  <Input id="cacNumber" value={formData.cacNumber} onChange={(e) => handleInputChange("cacNumber", e.target.value)} disabled={!isEditingBusiness || isLoading} className="dark:bg-background" placeholder="Enter registration number" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cacCompanyType" className="text-xs">Registration type</Label>
                  <select id="cacCompanyType" value={cacCompanyType} disabled={!isEditingBusiness || isLoading} onChange={(event) => setCacCompanyType(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60">
                    <option value="" disabled>Select registration type</option>
                    <option value="BUSINESS_NAME">Business name</option>
                    <option value="COMPANY">Company</option>
                    <option value="INCORPORATED_TRUSTEES">Incorporated trustees</option>
                    <option value="LIMITED_PARTNERSHIP">Limited partnership</option>
                    <option value="LIMITED_LIABILITY_PARTNERSHIP">Limited liability partnership</option>
                  </select>
                </div>
                {isCurrentCacVerified && cacRegisteredName && <p className="text-xs text-muted-foreground">Registered name: <span className="font-medium text-foreground">{cacRegisteredName}</span></p>}
                {isCurrentCacVerified ? <p className="text-xs text-emerald-700">CAC verified</p> : cacVerifiedAt ? <p className="text-xs text-amber-700">Edited CAC details are not verified. The previously verified record remains saved until verification succeeds.</p> : <p className="text-xs text-muted-foreground">Not verified</p>}
                {isEditingBusiness && <Button onClick={handleSaveBusiness} size="sm" disabled={isLoading}>{isLoading ? "Verifying..." : "Verify CAC"}</Button>}
              </div>

              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="nin" className="text-xs">National Identification Number (NIN)</Label>
                  <Input id="nin" inputMode="numeric" autoComplete="off" maxLength={11} value={ninNumber} onChange={(event) => setNinNumber(event.target.value.replace(/\D/g, "").slice(0, 11))} disabled={isVerifyingNin} placeholder={ninLast4 ? `Verified NIN ending ${ninLast4}` : "Enter 11-digit NIN"} />
                </div>
                {ninVerifiedAt ? <p className="text-xs text-emerald-700">NIN verified · ending {ninLast4}</p> : <p className="text-xs text-muted-foreground">Not verified</p>}
                <Button onClick={handleVerifyNin} size="sm" variant="outline" disabled={isVerifyingNin || ninNumber.length !== 11}>{isVerifyingNin ? "Verifying..." : ninVerifiedAt ? "Verify replacement NIN" : "Verify NIN"}</Button>
              </div>
            </div> : <p className="rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">NIN and CAC verification is currently available for Nigerian vendor accounts only.</p>}
          </div>
        </CardContent>
      </Card>

      {/* Modals */}
      <AddStoreModal
        isOpen={isAddStoreModalOpen}
        onClose={handleCloseStoreModal}
        stores={stores}
        setStores={setStores}
        editStore={editingStore}
        isEditMode={isEditStoreMode}
      />

      <DeleteStoreModal
        isOpen={isDeleteStoreModalOpen}
        onClose={() => {
          setIsDeleteStoreModalOpen(false);
          setStoreToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        store={storeToDelete}
      />
    </div>
  );
}

export default AccountInformation;
