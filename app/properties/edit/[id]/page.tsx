
"use client";

import {
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { Suspense } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { supabase } from "@/lib/supabase";


const states = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi",
  "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
  "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo",
  "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi",
  "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger",
  "Ogun", "Ondo", "Osun", "Oyo", "Plateau",
  "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
  "Federal Capital Territory",
];

const MAX_PHOTOS = 6;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

type PropertyForm = {
  title: string;
  description: string;
  property_type: string;
  state: string;
  city: string;
  area: string;
  bedrooms: string;
  bathrooms: string;
  rent_amount: string;
  payment_period: string;
  additional_costs: string;
};

function EditPropertyContent() {
  const router = useRouter();
  const params = useParams();
  const propertyId = params.id as string;

  const [form, setForm] = useState<PropertyForm>({
    title: "",
    description: "",
    property_type: "",
    state: "",
    city: "",
    area: "",
    bedrooms: "1",
    bathrooms: "1",
    rent_amount: "",
    payment_period: "yearly",
    additional_costs: "0",
  });

  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const urls = selectedImages.map((file) =>
      URL.createObjectURL(file)
    );

    setPreviewUrls(urls);

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [selectedImages]);

  useEffect(() => {
    async function loadProperty() {
      try {
        if (!propertyId) return;

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data: property, error: propertyError } =
          await supabase
            .from("properties")
            .select("*")
            .eq("id", propertyId)
            .eq("owner_id", user.id)
            .single();

        if (propertyError) throw propertyError;

        setForm({
          title: property.title || "",
          description: property.description || "",
          property_type: property.property_type || "",
          state: property.state || "",
          city: property.city || "",
          area: property.area || "",
          bedrooms: String(property.bedrooms ?? 1),
          bathrooms: String(property.bathrooms ?? 1),
          rent_amount: String(property.rent_amount ?? ""),
          payment_period: property.payment_period || "yearly",
          additional_costs: String(property.additional_costs ?? 0),
        });

        setExistingImages(
          Array.isArray(property.image_urls)
            ? property.image_urls
            : []
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load this property."
        );
      } finally {
        setLoading(false);
      }
    }

    loadProperty();
  }, [propertyId, router]);

  function updateField(
    event: ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    setError("");

    const files = Array.from(event.target.files || []);

    if (existingImages.length + selectedImages.length + files.length > MAX_PHOTOS) {
      setError(`You can have a maximum of ${MAX_PHOTOS} property photos.`);
      event.target.value = "";
      return;
    }

    const invalidFile = files.find(
      (file) => !file.type.startsWith("image/")
    );

    if (invalidFile) {
      setError("Please select image files only.");
      event.target.value = "";
      return;
    }

    const oversizedFile = files.find(
      (file) => file.size > MAX_FILE_SIZE
    );

    if (oversizedFile) {
      setError("Each photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setSelectedImages((previous) => [...previous, ...files]);
    event.target.value = "";
  }

  function removeExistingImage(index: number) {
    setExistingImages((previous) =>
      previous.filter((_, imageIndex) => imageIndex !== index)
    );
  }

  function removeNewImage(index: number) {
    setSelectedImages((previous) =>
      previous.filter((_, imageIndex) => imageIndex !== index)
    );
  }

  function getStoragePath(publicUrl: string) {
    const marker = "/storage/v1/object/public/property-images/";
    const markerIndex = publicUrl.indexOf(marker);

    if (markerIndex === -1) return null;

    try {
      return decodeURIComponent(
        publicUrl.slice(markerIndex + marker.length).split("?")[0]
      );
    } catch {
      return null;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!form.title.trim() || !form.description.trim()) {
      setError("Please enter a property title and description.");
      return;
    }

    if (!form.rent_amount || Number(form.rent_amount) <= 0) {
      setError("Please enter a valid rent amount.");
      return;
    }

    setSaving(true);

    const uploadedPaths: string[] = [];

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: currentProperty, error: ownershipError } =
        await supabase
          .from("properties")
          .select("id, owner_id, image_urls")
          .eq("id", propertyId)
          .eq("owner_id", user.id)
          .single();

      if (ownershipError) throw ownershipError;

      if (currentProperty.owner_id !== user.id) {
        throw new Error("You are not authorised to edit this property.");
      }

      const imageUrls = [...existingImages];

      for (const file of selectedImages) {
        const extension =
          file.name.split(".").pop()?.toLowerCase() || "jpg";

        const filePath =
          `${user.id}/${propertyId}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("property-images")
          .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type,
          });

        if (uploadError) throw uploadError;

        uploadedPaths.push(filePath);

        const { data: publicUrlData } = supabase.storage
          .from("property-images")
          .getPublicUrl(filePath);

        imageUrls.push(publicUrlData.publicUrl);
      }

      if (imageUrls.length > MAX_PHOTOS) {
        throw new Error(`You can have a maximum of ${MAX_PHOTOS} photos.`);
      }

      const { error: updateError } = await supabase
        .from("properties")
        .update({
          title: form.title.trim(),
          description: form.description.trim(),
          property_type: form.property_type,
          state: form.state,
          city: form.city.trim(),
          area: form.area.trim(),
          bedrooms: Number(form.bedrooms),
          bathrooms: Number(form.bathrooms),
          rent_amount: Number(form.rent_amount),
          payment_period: form.payment_period,
          additional_costs: Number(form.additional_costs),
          image_urls: imageUrls,
          status: "pending",
        })
        .eq("id", propertyId)
        .eq("owner_id", user.id);

      if (updateError) throw updateError;

      // Remove photos the owner deleted, after the database update succeeds.
      const previousImages: string[] = Array.isArray(
        currentProperty.image_urls
      )
        ? currentProperty.image_urls
        : [];

      const removedImages = previousImages.filter(
        (url: string) => !existingImages.includes(url)
      );

      const pathsToRemove = removedImages
        .map(getStoragePath)
        .filter((path): path is string =>
          Boolean(path && path.startsWith(`${user.id}/`))
        );

      if (pathsToRemove.length > 0) {
        const { error: removalError } = await supabase.storage
          .from("property-images")
          .remove(pathsToRemove);

        if (removalError) {
          console.error("Some removed photos could not be deleted:", removalError);
        }
      }

      setSuccess(
        "Your changes have been saved. Your property has been sent for review."
      );

      setTimeout(() => {
        router.push("/my-properties");
      }, 1800);
    } catch (err: unknown) {
      console.error("Property update error:", err);

      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from("property-images")
          .remove(uploadedPaths);
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your changes. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  const totalPhotos = existingImages.length + selectedImages.length;

  if (loading) {
    return (
      <>
        <Navbar />
        <main className="add-property-page">
          <div className="add-property-container">
            <div className="my-properties-message">
              Loading property details...
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (error && !form.title) {
    return (
      <>
        <Navbar />
        <main className="add-property-page">
          <div className="add-property-container">
            <div className="property-form-error" role="alert">
              {error}
            </div>
            <button
              type="button"
              className="property-submit-button"
              onClick={() => router.push("/my-properties")}
            >
              Back to my properties
            </button>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />

      <main className="add-property-page">
        <div className="add-property-container">
          <div className="add-property-heading">
            <span>TRP PROPERTY MANAGEMENT</span>
            <h1>Edit your property</h1>
            <p>
              Update your property information and photos.
              Your changes will be reviewed before the listing is approved again.
            </p>
          </div>

          <form className="add-property-form" onSubmit={handleSubmit}>
            <section className="property-form-section">
              <h2>Property information</h2>

              <div className="property-form-field">
                <label htmlFor="title">Property title</label>
                <input
                  id="title"
                  name="title"
                  placeholder="e.g. Spacious 3-bedroom apartment"
                  value={form.title}
                  onChange={updateField}
                  required
                />
              </div>

              <div className="property-form-field">
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  name="description"
                  rows={5}
                  placeholder="Describe the property and its features..."
                  value={form.description}
                  onChange={updateField}
                  required
                />
              </div>

              <div className="property-form-field">
                <label htmlFor="property_type">Property type</label>
                <select
                  id="property_type"
                  name="property_type"
                  value={form.property_type}
                  onChange={updateField}
                  required
                >
                  <option value="">Select property type</option>
                  <option value="Apartment">Apartment</option>
                  <option value="Flat">Flat</option>
                  <option value="Detached house">Detached house</option>
                  <option value="Duplex">Duplex</option>
                  <option value="Bungalow">Bungalow</option>
                  <option value="Self-contained">Self-contained</option>
                  <option value="Room">Single room</option>
                  <option value="Terraced house">Terraced house</option>
                </select>
              </div>
            </section>

            <section className="property-form-section">
              <h2>Property photos</h2>
              <p className="property-photo-description">
                Keep existing photos, remove ones you no longer need,
                or add new ones. You can have up to six photos,
                with a maximum size of 5 MB each.
              </p>

              {existingImages.length > 0 && (
                <>
                  <h3>Current photos</h3>
                  <div className="property-photo-preview-grid">
                    {existingImages.map((url, index) => (
                      <div className="property-photo-preview" key={url}>
                        <img
                          src={url}
                          alt={`Current property photo ${index + 1}`}
                        />
                        <button
                          type="button"
                          onClick={() => removeExistingImage(index)}
                          aria-label={`Remove current photo ${index + 1}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <label
                htmlFor="property-images"
                className="property-photo-upload"
              >
                <span className="property-photo-upload-icon">+</span>
                <strong>Add more photos</strong>
                <span>Choose images from your device</span>
                <input
                  id="property-images"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageChange}
                  disabled={totalPhotos >= MAX_PHOTOS}
                />
              </label>

              {previewUrls.length > 0 && (
                <>
                  <h3>New photos</h3>
                  <div className="property-photo-preview-grid">
                    {previewUrls.map((url, index) => (
                      <div className="property-photo-preview" key={url}>
                        <img
                          src={url}
                          alt={`New property photo ${index + 1}`}
                        />
                        <button
                          type="button"
                          onClick={() => removeNewImage(index)}
                          aria-label={`Remove new photo ${index + 1}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <p className="property-photo-count">
                {totalPhotos} of {MAX_PHOTOS} photos
              </p>
            </section>

            <section className="property-form-section">
              <h2>Property location</h2>

              <div className="property-form-grid">
                <div className="property-form-field">
                  <label htmlFor="state">State</label>
                  <select
                    id="state"
                    name="state"
                    value={form.state}
                    onChange={updateField}
                    required
                  >
                    <option value="">Select state</option>
                    {states.map((state) => (
                      <option key={state} value={state}>
                        {state}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="property-form-field">
                  <label htmlFor="city">City</label>
                  <input
                    id="city"
                    name="city"
                    placeholder="e.g. Ikeja"
                    value={form.city}
                    onChange={updateField}
                    required
                  />
                </div>

                <div className="property-form-field property-full-width">
                  <label htmlFor="area">Area or neighbourhood</label>
                  <input
                    id="area"
                    name="area"
                    placeholder="e.g. Allen Avenue"
                    value={form.area}
                    onChange={updateField}
                    required
                  />
                </div>
              </div>
            </section>

            <section className="property-form-section">
              <h2>Property details</h2>

              <div className="property-form-grid">
                <div className="property-form-field">
                  <label htmlFor="bedrooms">Bedrooms</label>
                  <input
                    id="bedrooms"
                    name="bedrooms"
                    type="number"
                    min="0"
                    max="100"
                    value={form.bedrooms}
                    onChange={updateField}
                    required
                  />
                </div>

                <div className="property-form-field">
                  <label htmlFor="bathrooms">Bathrooms</label>
                  <input
                    id="bathrooms"
                    name="bathrooms"
                    type="number"
                    min="0"
                    max="100"
                    value={form.bathrooms}
                    onChange={updateField}
                    required
                  />
                </div>
              </div>
            </section>

            <section className="property-form-section">
              <h2>Rental pricing</h2>

              <div className="property-form-grid">
                <div className="property-form-field">
                  <label htmlFor="rent_amount">Rent amount (₦)</label>
                  <input
                    id="rent_amount"
                    name="rent_amount"
                    type="number"
                    min="1"
                    placeholder="e.g. 1500000"
                    value={form.rent_amount}
                    onChange={updateField}
                    required
                  />
                </div>

                <div className="property-form-field">
                  <label htmlFor="payment_period">Payment period</label>
                  <select
                    id="payment_period"
                    name="payment_period"
                    value={form.payment_period}
                    onChange={updateField}
                    required
                  >
                    <option value="yearly">Yearly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>

                <div className="property-form-field property-full-width">
                  <label htmlFor="additional_costs">
                    Additional costs (₦)
                  </label>
                  <input
                    id="additional_costs"
                    name="additional_costs"
                    type="number"
                    min="0"
                    value={form.additional_costs}
                    onChange={updateField}
                    required
                  />
                  <small>
                    Include known agency, legal or other move-in fees.
                  </small>
                </div>
              </div>
            </section>

            <div className="property-pending-note">
              <strong>What happens after saving?</strong>
              <p>
                Your updated property will be checked by TRP before
                it is approved for tenants to view.
              </p>
            </div>

            {error && (
              <div className="property-form-error" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="property-form-success" role="status">
                {success}
              </div>
            )}

            <div className="property-form-actions">
              <button
                type="button"
                className="my-properties-add-button"
                onClick={() => router.push("/my-properties")}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="property-submit-button"
                disabled={saving}
              >
                {saving ? "Saving changes..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      </main>

      <Footer />
    </>
  );
}
 
export default function EditPropertyPage() {
  return (
    <Suspense
      fallback={
        <main className="add-property-page">
          <div className="add-property-container">
            <p>Loading property editor...</p>
          </div>
        </main>
      }
    >
      <EditPropertyContent />
    </Suspense>
  );
}