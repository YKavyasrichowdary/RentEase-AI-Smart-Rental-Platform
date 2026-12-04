"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ImagePlus,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  DashboardShell,
  Panel,
} from "@/components/rentease/DashboardShell";

import { Disclaimer } from "@/components/rentease/Section";

import { cn } from "@/lib/utils";

import {
  AMENITIES,
  CITIES,
  FURNISHING,
  PROPERTY_TYPES,
} from "@/lib/rentease-data";

import {
  AssessmentPanel,
} from "@/components/rentease/landlord/AssessmentPanel";

import {
  FormField,
} from "@/components/rentease/landlord/FormField";
type AssessmentSignal = {
  key: string;
  label: string;
  weight: number;
  score: number | null;
  status: "AVAILABLE" | "UNAVAILABLE";
  explanation: string;
  warnings: string[];
};

type Assessment = {
  score: number;
  scoreStatus: "COMPLETE" | "PROVISIONAL";
  availableWeight: number;
  signals: AssessmentSignal[];
  issues: string[];
  estimate: {
    low: number;
    mid: number;
    high: number;
    typicalAbsoluteError?: number;
  } | null;
  listed: number;
};

type PropertyImageItem = {
  preview: string;
  file?: File;
  id?: string;
  url?: string;
  storageKey?: string | null;
};

type PropertyForm = {
  title: string;
  type: string;
  city: string;
  locality: string;
  rent: string;
  area: string;
  beds: string;
  baths: string;
  furnishing: string;
  description: string;
  floor: string;
  propertyAge: string;
  parking: string;
};

type RentalMode = "ENTIRE_PROPERTY" | "INDIVIDUAL_ROOMS";

type RoomPricingMode = "COMMON" | "INDIVIDUAL";

type RentalRoom = {
  clientId: string;
  id?: string;
  name: string;
  description: string;
  rent: string;
  area: string;
  maxOccupants: string;
};

export default function AddPropertyClient() {
  const [form, setForm] = useState<PropertyForm>({
    title: "",
    type: "Apartment",
    city: "Hyderabad",
    locality: "",
    rent: "",
    area: "",
    beds: "2",
    baths: "2",
    furnishing: "Semi-furnished",
    description: "",
    floor: "",
    propertyAge: "",
    parking: "NONE",
  });

  const [amenities, setAmenities] =
    useState<string[]>([]);

  const [images, setImages] = useState<PropertyImageItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [errors, setErrors] =
    useState<Record<string, string | undefined>>({});

  const [loading, setLoading] =
    useState(false);

  // Stores the ID of the draft created in the database.
  const [propertyId, setPropertyId] =
    useState<string | null>(null);

  const [assessment, setAssessment] =
    useState<Assessment | null>(null);

  const [submitted, setSubmitted] = useState(false);

  const [rentalMode, setRentalMode] =
    useState<RentalMode>("ENTIRE_PROPERTY");

  const [roomPricingMode, setRoomPricingMode] =
    useState<RoomPricingMode>("COMMON");

  const [rooms, setRooms] = useState<RentalRoom[]>([]);

  const [localities, setLocalities] = useState<string[]>([]);
  const [localityLoading, setLocalityLoading] = useState(true);
  const [localityError, setLocalityError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadLocalities() {
      try {
        setLocalityLoading(true);
        setLocalityError(null);

        const response = await fetch("/api/ml/localities", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ?? "Unable to load supported localities."
          );
        }

        if (!Array.isArray(data.localities)) {
          throw new Error("Invalid locality data received.");
        }

        if (!cancelled) {
          setLocalities(data.localities);
        }
      } catch (error) {
        if (!cancelled) {
          setLocalityError(
            error instanceof Error
              ? error.message
              : "Unable to load supported localities."
          );
        }
      } finally {
        if (!cancelled) {
          setLocalityLoading(false);
        }
      }
    }

    loadLocalities();

    return () => {
      cancelled = true;
    };
  }, []);
  const set = (
    key: keyof PropertyForm,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));

    // Property details changed: previous assessment is no longer valid.
    setAssessment(null);

    setErrors((current) => ({
      ...current,
      [key]: undefined,
    }));
  };
  const addRoom = () => {
    if (rooms.length >= 50) {
      toast.error("You can add a maximum of 50 rooms.");
      return;
    }

    setRooms((current) => [
      ...current,
      {
        clientId: crypto.randomUUID(),
        name: "",
        description: "",
        rent: "",
        area: "",
        maxOccupants: "1",
      },
    ]);

    setAssessment(null);
  };

  const updateRoom = (
    clientId: string,
    key: keyof Omit<RentalRoom, "clientId" | "id">,
    value: string,
  ) => {
    setRooms((current) =>
      current.map((room) =>
        room.clientId === clientId
          ? { ...room, [key]: value }
          : room,
      ),
    );

    setAssessment(null);
  };

  const removeRoom = (clientId: string) => {
    setRooms((current) =>
      current.filter((room) => room.clientId !== clientId),
    );

    setAssessment(null);
  };

  const submit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const next: Record<string, string> = {};

    if (form.title.trim().length < 5) {
      next.title = "Give the listing a descriptive title.";
    }

    if (!form.locality || !localities.includes(form.locality)) {
  next.locality = "Select a supported Hyderabad locality.";
}

    if (
      rentalMode === "ENTIRE_PROPERTY" ||
      roomPricingMode === "COMMON"
    ) {
      if (!form.rent || Number(form.rent) < 1000) {
        next.rent = "Enter a monthly rent of at least ₹1,000.";
      }
    }

    if (
      rentalMode === "INDIVIDUAL_ROOMS" &&
      rooms.length === 0
    ) {
      next.rooms = "Add at least one room.";
    }

    if (rentalMode === "INDIVIDUAL_ROOMS") {
      const roomNames = rooms.map((room) =>
        room.name.trim().toLowerCase()
      );


      if (roomNames.some((name) => !name)) {
        next.rooms = "Enter a name for every room.";
      } else if (new Set(roomNames).size !== roomNames.length) {
        next.rooms = "Room names must be unique.";
      }

      if (
        roomPricingMode === "INDIVIDUAL" &&
        rooms.some(
          (room) =>
            !room.rent ||
            Number(room.rent) < 1000 ||
            Number(room.rent) > 10000000
        )
      ) {
        next.rooms = "Enter a valid rent of at least ₹1,000 for every room.";
      }
      if (
        rooms.some(
          (room) =>
            !room.area ||
            !Number.isInteger(Number(room.area)) ||
            Number(room.area) <= 0
        )
      ) {
        next.rooms = "Enter a valid area in sq ft for every room.";
      }

      if (
        form.floor === "" ||
        !Number.isInteger(Number(form.floor)) ||
        Number(form.floor) < 0 ||
        Number(form.floor) > 200
      ) {
        next.floor = "Enter a floor number between 0 and 200.";
      }

      if (
        form.propertyAge !== "" &&
        (!Number.isInteger(Number(form.propertyAge)) ||
          Number(form.propertyAge) < 0 ||
          Number(form.propertyAge) > 200)
      ) {
        next.propertyAge = "Property age must be between 0 and 200 years.";
      }

      if (
        !["BOTH", "TWO_WHEELER", "FOUR_WHEELER", "NONE"].includes(form.parking)
      ) {
        next.parking = "Select a valid parking option.";
      }

      if (
        rooms.some(
          (room) =>
            !room.maxOccupants ||
            !Number.isInteger(Number(room.maxOccupants)) ||
            Number(room.maxOccupants) < 1
        )
      ) {
        next.rooms = "Enter the maximum occupancy for every room.";
      }
    }
    if (
      rentalMode === "INDIVIDUAL_ROOMS" &&
      rooms.some(
        (room) =>
          !room.area ||
          !Number.isInteger(Number(room.area)) ||
          Number(room.area) <= 0
      )
    ) {
      next.rooms = "Enter a valid area in sq ft for every room.";
    }

    if (
      rentalMode === "INDIVIDUAL_ROOMS" &&
      rooms.some(
        (room) =>
          !room.maxOccupants ||
          !Number.isInteger(Number(room.maxOccupants)) ||
          Number(room.maxOccupants) < 1
      )
    ) {
      next.rooms = "Enter the maximum occupancy for every room.";
    }

    if (!form.area || Number(form.area) < 150) {
      next.area = "Enter the carpet area in sq ft.";
    }

    if (form.description.trim().length < 40) {
      next.description =
        "Write at least 40 characters so tenants know what to expect.";
    }


    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    setLoading(true);
    setAssessment(null);
    const advertisedRent =
      rentalMode === "INDIVIDUAL_ROOMS" &&
        roomPricingMode === "INDIVIDUAL"
        ? Math.min(...rooms.map((room) => Number(room.rent)))
        : Number(form.rent);

    try {

      const propertyPayload = {
        title: form.title.trim(),
        description: form.description.trim(),
        type: form.type,
        city: form.city,
        locality: form.locality.trim(),

        rent:
          rentalMode === "INDIVIDUAL_ROOMS" &&
            roomPricingMode === "INDIVIDUAL"
            ? undefined
            : Number(form.rent),

        area: Number(form.area),
        bedrooms: Number(form.beds),
        bathrooms: Number(form.baths),
        floor: Number(form.floor),
        propertyAge: form.propertyAge === "" ? null : Number(form.propertyAge),
        parking: form.parking,
        furnishing: form.furnishing,
        amenities,
        latitude: null,
        longitude: null,

        rentalMode,
        roomPricingMode:
          rentalMode === "ENTIRE_PROPERTY"
            ? "COMMON"
            : roomPricingMode,

        ...(rentalMode === "INDIVIDUAL_ROOMS"
          ? {
            rooms: rooms.map((room) => ({
              ...(room.id ? { id: room.id } : {}),
              name: room.name.trim(),
              description: room.description.trim(),
              area: Number(room.area),
              maxOccupants: Number(room.maxOccupants),
              ...(roomPricingMode === "INDIVIDUAL"
                ? { rent: Number(room.rent) }
                : {}),
            })),
          }
          : {}),
      };


      const response = await fetch(
        propertyId
          ? `/api/properties/${propertyId}`
          : "/api/properties",
        {
          method: propertyId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(propertyPayload),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to create property."
        );
      }


      const savedPropertyId: string = data.property.id;
      setPropertyId(savedPropertyId);

      // Fetch the saved rental units so subsequent PUT requests
      // preserve their database IDs instead of creating duplicates.
      const detailsResponse = await fetch("/api/landlord/properties");
      const detailsData = await detailsResponse.json();

      if (!detailsResponse.ok || !Array.isArray(detailsData.properties)) {
        throw new Error("Unable to retrieve saved rental units.");
      }

      const savedProperty = detailsData.properties.find(
        (property: { id: string }) => property.id === savedPropertyId
      );

      if (!savedProperty) {
        throw new Error("Saved property was not found.");
      }

      const savedUnits = savedProperty.rentalUnits ?? [];

      if (rentalMode === "INDIVIDUAL_ROOMS") {
        setRooms((current) =>
          current.map((room) => {
            const savedUnit = savedUnits.find(
              (unit: { id: string; name: string }) =>
                unit.name === room.name.trim()
            );

            return savedUnit
              ? { ...room, id: savedUnit.id }
              : room;
          })
        );
      }



      const pendingImages = images.filter((image) => image.file);

      for (const [index, image] of pendingImages.entries()) {
        if (!image.file) continue;

        const formData = new FormData();
        formData.append("file", image.file);
        formData.append(
          "sortOrder",
          String(images.findIndex((item) => item === image))
        );

        const imageResponse = await fetch(
          `/api/properties/${savedPropertyId}/images`,
          {
            method: "POST",
            body: formData,
          }
        );

        const imageData = await imageResponse.json();

        if (!imageResponse.ok) {
          throw new Error(
            imageData.message ||
            `Unable to upload image ${index + 1}.`
          );
        }

        setImages((current) =>
          current.map((item) =>
            item === image
              ? {
                preview: imageData.image.url,
                id: imageData.image.id,
                url: imageData.image.url,
                storageKey: imageData.image.storageKey,
              }
              : item
          )
        );
      }


      // Generate the assessment using the server-side API.
      const assessmentResponse = await fetch(
        `/api/properties/${savedPropertyId}/assessment`,
        {
          method: "POST",
        },
      );

      const assessmentData = await assessmentResponse.json();

      if (!assessmentResponse.ok) {
        throw new Error(
          assessmentData.error || "Unable to generate property assessment.",
        );
      }

      const serverAssessment = assessmentData.assessment;

      // Prepare explanations for the existing assessment panel.
      const issues: string[] = [];

      if (images.length < 5) {
        issues.push(
          "Add at least five property photos, including an exterior shot.",
        );
      }

      if (serverAssessment.listedRentOutsideRange) {
        issues.push(
          "Listed rent is outside the estimated range. Admin review will be required.",
        );
      }

      if (amenities.length < 3) {
        issues.push(
          "List the building amenities tenants filter by.",
        );
      }

      if (form.description.trim().length < 140) {
        issues.push(
          "Expand the description with floor, facing and nearby landmarks.",
        );
      }

      setAssessment({
        score: serverAssessment.trustScore,
        scoreStatus: serverAssessment.scoreStatus,
        availableWeight: serverAssessment.availableWeight,
        signals: serverAssessment.signals,
        issues,
        estimate: serverAssessment.estimate,
        listed: advertisedRent,
      });

      toast.success("Property assessment completed", {
        description: `Server-generated Listing Reliability Score: ${serverAssessment.trustScore}/100.`,
      });
    } catch (error) {
      console.error(
        "Create property error:",
        error,
      );

      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to create property.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!propertyId || !assessment) {
      toast.error("Save the property and generate its assessment first.");
      return;
    }



    setLoading(true);

    try {
      const response = await fetch(
        `/api/properties/${propertyId}/submit`,
        {
          method: "POST",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to submit property for review."
        );
      }

      setSubmitted(true);

      toast.success("Property submitted for Admin review.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to submit property."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleAmenity = (amenity: string) => {
    setAmenities((current) =>
      current.includes(amenity)
        ? current.filter((item) => item !== amenity)
        : [...current, amenity],
    );

    setAssessment(null);
  };

  const handleImageSelect = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);

    if (files.length === 0) {
      return;
    }

    const MAX_IMAGE_SIZE = 1 * 1024 * 1024;
    const MAX_IMAGES = 15;

    const allowedImageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    const validFiles = files.filter((file) => {
      if (!allowedImageTypes.includes(file.type)) {
        toast.error(
          `${file.name}: Only JPEG, PNG and WebP images are allowed.`,
        );
        return false;
      }

      if (file.size === 0 || file.size >= MAX_IMAGE_SIZE) {
        toast.error(
          `${file.name}: Image must be smaller than 1 MB.`,
        );
        return false;
      }

      return true;
    });

    const remainingSlots = MAX_IMAGES - images.length;

    const filesToAdd = validFiles.slice(0, remainingSlots);

    if (validFiles.length > remainingSlots) {
      toast.error("You can upload a maximum of 15 images.");
    }

    const newImages = filesToAdd.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));

    setImages((current) => [
      ...current,
      ...newImages,
    ]);

    setAssessment(null);

    // Allows selecting the same file again later.
    event.target.value = "";
  };
  const removeImage = async (index: number) => {
    const image = images[index];

    if (!image) return;

    // If the image is already saved, delete it from the backend first.
    if (image.id) {
      if (!propertyId) {
        toast.error("Property ID is missing.");
        return;
      }

      try {
        const response = await fetch(
          `/api/properties/${propertyId}/images`,
          {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              imageId: image.id,
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to delete image."
          );
        }

        toast.success("Image deleted successfully.");
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Unable to delete image."
        );
        return;
      }
    }

    // Remove from the UI only after backend deletion succeeds.
    if (image.file) {
      URL.revokeObjectURL(image.preview);
    }

    setImages((current) =>
      current.filter((_, imageIndex) => imageIndex !== index)
    );

    setAssessment(null);
  };

  return (
    <DashboardShell
      role="Landlord"
      title="Add a property"
      subtitle="Publish a listing and RentEase generates a listing reliability assessment and rent estimate before it goes live."
      nav={[
        {
          label: "Overview",
          href: "/dashboard/landlord",
        },
        {
          label: "Add Property",
          href: "/dashboard/landlord/add",
        },
        {
          label: "Properties",
          href: "/properties",
        },
        {
          label: "Rent Estimator",
          href: "/rent-estimator",
        },
      ]}
      actions={
        <Button

          variant="outline"
        >
          <Link href="/dashboard/landlord">
            Back to overview
          </Link>
        </Button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        {/* Form */}
        <form
          onSubmit={submit}
          className="surface-panel space-y-5 p-6 sm:p-7"
        >
          <FormField
            label="Property title"
            error={errors.title}
          >
            <Input
              value={form.title}
              onChange={(event) =>
                set(
                  "title",
                  event.target.value,
                )
              }
              placeholder="Spacious 2 BHK with balcony"
            />
          </FormField>

          {/* Rental Mode */}
          <Panel
            title="What are you renting?"
            description="Choose whether tenants can rent the complete property or individual rooms."
          >
            <FormField label="Rental type">
              <Select
                value={rentalMode}
                onValueChange={(value) => {
                  if (
                    value !== "ENTIRE_PROPERTY" &&
                    value !== "INDIVIDUAL_ROOMS"
                  ) {
                    return;
                  }

                  setRentalMode(value);
                  setAssessment(null);

                  if (
                    value === "INDIVIDUAL_ROOMS" &&
                    rooms.length === 0
                  ) {
                    setRooms([
                      {
                        clientId: crypto.randomUUID(),
                        name: "",
                        description: "",
                        rent: "",
                        area: "",
                        maxOccupants: "1",
                      },
                    ]);
                  }

                  if (value === "ENTIRE_PROPERTY") {
                    setRoomPricingMode("COMMON");
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose rental type" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="ENTIRE_PROPERTY">
                    Entire Apartment / House
                  </SelectItem>
                  <SelectItem value="INDIVIDUAL_ROOMS">
                    Individual Rooms
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {rentalMode === "INDIVIDUAL_ROOMS" && (
              <div className="mt-4 space-y-4">
                <FormField label="Room pricing method">
                  <Select
                    value={roomPricingMode}
                    onValueChange={(value) => {
                      if (
                        value !== "COMMON" &&
                        value !== "INDIVIDUAL"
                      ) {
                        return;
                      }

                      setRoomPricingMode(value);
                      setAssessment(null);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Choose pricing method" />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="COMMON">
                        Same rent for every room
                      </SelectItem>
                      <SelectItem value="INDIVIDUAL">
                        Different rent for each room
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <p className="text-sm text-muted-foreground">
                  {roomPricingMode === "COMMON"
                    ? "You will enter one monthly rent that applies to every room."
                    : "You can enter a separate monthly rent for each room."}
                </p>
              </div>
            )}
          </Panel>

          {/* Individual Rooms */}
          {rentalMode === "INDIVIDUAL_ROOMS" && (
            <Panel
              title="Room details"
              description="Add the rooms available for individual rental."
            >
              <div className="space-y-4">
                {rooms.map((room, index) => (
                  <div
                    key={room.clientId}
                    className="space-y-3 rounded-xl border border-border p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">
                        Room {index + 1}
                      </h3>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeRoom(room.clientId)}
                      >
                        Remove
                      </Button>
                    </div>

                    <FormField label="Room name">
                      <Input
                        value={room.name}
                        onChange={(event) =>
                          updateRoom(
                            room.clientId,
                            "name",
                            event.target.value,
                          )
                        }
                        placeholder="Example: Master Bedroom"
                      />
                    </FormField>

                    <FormField label="Room description (optional)">
                      <Textarea
                        rows={2}
                        value={room.description}
                        onChange={(event) =>
                          updateRoom(
                            room.clientId,
                            "description",
                            event.target.value,
                          )
                        }
                        placeholder="Example: Attached bathroom and balcony"
                      />
                    </FormField>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField label="Room area (sq ft)">
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          value={room.area}
                          onChange={(event) =>
                            updateRoom(
                              room.clientId,
                              "area",
                              event.target.value
                            )
                          }
                          placeholder="150"
                        />
                      </FormField>

                      <FormField label="Maximum occupants">
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          value={room.maxOccupants}
                          onChange={(event) =>
                            updateRoom(
                              room.clientId,
                              "maxOccupants",
                              event.target.value
                            )
                          }
                          placeholder="2"
                        />
                      </FormField>
                    </div>

                    {roomPricingMode === "INDIVIDUAL" && (

                      <FormField label="Monthly Rent per Room (₹)">
                        <Input
                          inputMode="numeric"
                          value={room.rent}
                          onChange={(event) =>
                            updateRoom(
                              room.clientId,
                              "rent",
                              event.target.value.replace(
                                /[^0-9]/g,
                                "",
                              ),
                            )
                          }
                          placeholder="10000"
                        />
                      </FormField>
                    )}
                  </div>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={addRoom}
                  disabled={rooms.length >= 50}
                >
                  + Add another room
                </Button>

                <p className="text-xs text-muted-foreground">
                  Maximum 50 rooms per property.
                </p>
              </div>
            </Panel>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Property type">
              <Select
                value={form.type}
                onValueChange={(value) =>
                  value && set("type", value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {PROPERTY_TYPES.map(
                    (type) => (
                      <SelectItem
                        key={type}
                        value={type}
                      >
                        {type}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="City">
              <Select
                value={form.city}
                onValueChange={(value) =>
                  value && set("city", value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {CITIES.map((city) => (
                    <SelectItem
                      key={city}
                      value={city}
                    >
                      {city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="Locality"
              error={errors.locality}
            >
              <Select
                value={form.locality}
                onValueChange={(value) => {
                  if (value) set("locality", value);
                }}
                disabled={localityLoading || localities.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      localityLoading
                        ? "Loading localities..."
                        : "Select locality"
                    }
                  />
                </SelectTrigger>

                <SelectContent>
                  {localities.map((locality) => (
                    <SelectItem key={locality} value={locality}>
                      {locality}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {localityError && (
              <p className="text-sm text-destructive">
                {localityError}
              </p>
            )}

            {(
              rentalMode === "ENTIRE_PROPERTY" ||
              roomPricingMode === "COMMON"
            ) && (
                <FormField
                  label={
                    rentalMode === "INDIVIDUAL_ROOMS"
                      ? "Common Monthly Rent per Room (₹)"
                      : "Monthly rent (₹)"
                  }
                  error={errors.rent}
                >
                  <Input
                    inputMode="numeric"
                    value={form.rent}
                    onChange={(event) =>
                      set(
                        "rent",
                        event.target.value.replace(
                          /[^0-9]/g,
                          "",
                        ),
                      )
                    }
                    placeholder="24000"
                  />
                </FormField>
              )}

            <FormField
              label="Area (sq ft)"
              error={errors.area}
            >
              <Input
                inputMode="numeric"
                value={form.area}
                onChange={(event) =>
                  set(
                    "area",
                    event.target.value.replace(
                      /[^0-9]/g,
                      "",
                    ),
                  )
                }
                placeholder="1250"
              />
            </FormField>

            <FormField label="Furnishing">
              <Select
                value={form.furnishing}
                onValueChange={(value) =>
                  value &&
                  set(
                    "furnishing",
                    value,
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {FURNISHING.map(
                    (furnishing) => (
                      <SelectItem
                        key={furnishing}
                        value={furnishing}
                      >
                        {furnishing}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Bedrooms">
              <Select
                value={form.beds}
                onValueChange={(value) =>
                  value && set("beds", value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {[
                    "1",
                    "2",
                    "3",
                    "4",
                    "5",
                  ].map((number) => (
                    <SelectItem
                      key={number}
                      value={number}
                    >
                      {number} BHK
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Bathrooms">
              <Select
                value={form.baths}
                onValueChange={(value) =>
                  value && set("baths", value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {[
                    "1",
                    "2",
                    "3",
                    "4",
                  ].map((number) => (
                    <SelectItem
                      key={number}
                      value={number}
                    >
                      {number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Floor number" error={errors.floor}>
              <Input
                type="number"
                min="0"
                max="200"
                step="1"
                value={form.floor}
                onChange={(event) =>
                  set("floor", event.target.value.replace(/[^0-9]/g, ""))
                }
                placeholder="Enter floor number"
              />
            </FormField>

            <FormField label="Property age (years)" error={errors.propertyAge}>
              <Input
                type="number"
                min="0"
                max="200"
                step="1"
                value={form.propertyAge}
                onChange={(event) =>
                  set("propertyAge", event.target.value.replace(/[^0-9]/g, ""))
                }
                placeholder="Optional"
              />
            </FormField>

            <FormField label="Parking availability" error={errors.parking}>
              <Select
                value={form.parking}
                onValueChange={(value) => value && set("parking", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose parking availability" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BOTH">Two-wheeler and four-wheeler</SelectItem>
                  <SelectItem value="TWO_WHEELER">Two-wheeler only</SelectItem>
                  <SelectItem value="FOUR_WHEELER">Four-wheeler only</SelectItem>
                  <SelectItem value="NONE">No parking</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          {/* Amenities */}
          <FormField label="Amenities">
            <div className="flex flex-wrap gap-2">
              {AMENITIES.map((amenity) => {
                const active =
                  amenities.includes(
                    amenity,
                  );

                return (
                  <label
                    key={amenity}
                    className={
                      cn(
                        "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary/40 bg-accent text-accent-foreground"
                          : "border-border bg-card text-muted-foreground hover:border-primary/30",
                      )
                    }
                  >
                    <Checkbox
                      checked={active}
                      onCheckedChange={() =>
                        toggleAmenity(
                          amenity,
                        )
                      }
                      className="size-3.5"
                    />

                    {amenity}
                  </label>
                );
              })}
            </div>
          </FormField>

          {/* Description */}
          <FormField
            label="Description"
            error={errors.description}
          >
            <Textarea
              rows={5}
              value={form.description}
              onChange={(event) =>
                set(
                  "description",
                  event.target.value,
                )
              }
              placeholder="Describe the layout, floor, facing, nearby landmarks and what is included in the rent."
            />
          </FormField>

          {/* Images */}
          <FormField label="Property images">
            <div className="flex flex-wrap gap-3">
              {images.map((image, index) => (
                <div
                  key={`${image.preview}-${index}`}
                  className="relative size-24 overflow-hidden rounded-lg border border-border bg-surface"
                >
                  <img
                    src={image.preview}
                    alt={`Property image ${index + 1}`}
                    className="h-full w-full object-cover"
                  />

                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/70 text-white"
                    aria-label={`Remove image ${index + 1}`}
                  >
                    ×
                  </button>
                </div>
              ))}

              {images.length < 15 && (
                <button
                  type="button"
                  onClick={() =>
                    fileInputRef.current?.click()
                  }
                  className="grid size-24 place-items-center rounded-lg border border-dashed border-border bg-surface text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  aria-label="Add property image"
                >
                  <ImagePlus className="size-5" />
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleImageSelect}
                className="hidden"
              />
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              Upload 5–15 images. Each image must be smaller than 1 MB.
              Supported formats: JPEG, PNG and WebP.
            </p>
          </FormField>

          {/* Save Draft and Submit for Review */}
          {submitted ? (
            <div className="rounded-lg border border-border bg-muted p-4 text-center">
              <ShieldCheck className="mx-auto mb-2 size-6" />
              <p className="font-semibold">Submitted for Admin Review</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your property is awaiting Admin approval.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                {loading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                {loading ? "Saving and generating assessment…" : "Save"}
              </Button>

              {assessment && (
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={loading || !propertyId}
                  onClick={handleSubmitForReview}
                >
                  Submit for Review
                </Button>
              )}
            </div>
          )}
        </form>

        {/* Assessment */}
        <div className="lg:sticky lg:top-24">
          {loading ? (
            <Panel
              title="Listing Reliability Assessment"
              description="Reviewing your listing…"
            >
              <div className="space-y-4">
                <div className="mx-auto size-36 animate-pulse rounded-full bg-surface-strong" />

                <div className="h-3 w-full animate-pulse rounded bg-surface-strong" />

                <div className="h-3 w-4/5 animate-pulse rounded bg-surface-strong" />

                <div className="h-20 w-full animate-pulse rounded-xl bg-surface-strong" />
              </div>
            </Panel>
          ) : assessment ? (
            <AssessmentPanel
              assessment={assessment}
            />
          ) : (
            <Panel
              title="Listing Reliability Assessment"
              description="Submit the form to generate a trust assessment, risk indicators and a rent estimate."
            >
              <Disclaimer>
                The Listing Reliability Assessment evaluates listing completeness, price reasonableness, listing consistency, photo coverage, and location data quality. The score is an indicative assessment based on the information provided and available rent-estimation data. It does not verify landlord identity, property ownership or legal title, the physical property address, or photo authenticity. If rent-estimation data is unavailable, the assessment may be provisional and require manual review.
              </Disclaimer>
            </Panel>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}