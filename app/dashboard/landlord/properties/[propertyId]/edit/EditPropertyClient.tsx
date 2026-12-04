
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, ShieldCheck } from "lucide-react";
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

import { AssessmentPanel } from "@/components/rentease/landlord/AssessmentPanel";
import { FormField } from "@/components/rentease/landlord/FormField";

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

type PropertyImage = {
    id: string;
    url: string;
    storageKey?: string | null;
};

type ImageItem = {
    preview: string;
    file?: File;
    id?: string;
};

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

const EMPTY_FORM: PropertyForm = {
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
};

export default function EditPropertyClient({
    propertyId,
}: {
    propertyId: string;
}) {
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [form, setForm] = useState<PropertyForm>(EMPTY_FORM);
    const [amenities, setAmenities] = useState<string[]>([]);
    const [images, setImages] = useState<ImageItem[]>([]);
    const [deletedImageIds, setDeletedImageIds] = useState<string[]>([]);
    const [assessment, setAssessment] = useState<Assessment | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [assessing, setAssessing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [pageError, setPageError] = useState("");
    const [submitted, setSubmitted] = useState(false);
    const [propertyStatus, setPropertyStatus] = useState("DRAFT");
    const [rejectionReason, setRejectionReason] = useState("");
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
    useEffect(() => {
        let active = true;

        async function loadProperty() {
            try {
                const response = await fetch(
                    `/api/properties/${propertyId}`,
                    { cache: "no-store" }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || "Unable to load property.");
                }

                const property = data.property ?? data;

                if (
                    property.status !== "DRAFT" &&
                    property.status !== "REJECTED"
                ) {
                    throw new Error(
                        "Only draft or rejected properties can be edited."
                    );
                }

                setPropertyStatus(property.status);
                setRejectionReason(property.rejectionReason ?? "");

                if (!active) return;

                setForm({
                    title: property.title ?? "",
                    type: property.type ?? "Apartment",
                    city: property.city ?? "Hyderabad",
                    locality: property.locality ?? "",
                    rent: String(property.rent ?? ""),
                    area: String(property.area ?? ""),
                    beds: String(property.bedrooms ?? 2),
                    baths: String(property.bathrooms ?? 2),
                    furnishing: property.furnishing ?? "Semi-furnished",
                    description: property.description ?? "",
                    floor: String(property.floor ?? ""),
                    propertyAge: property.propertyAge == null
                        ? ""
                        : String(property.propertyAge),
                    parking: property.parking ?? "NONE",
                });

                setAmenities(property.amenities ?? []);
                setRentalMode(
                    property.rentalMode === "INDIVIDUAL_ROOMS"
                        ? "INDIVIDUAL_ROOMS"
                        : "ENTIRE_PROPERTY"
                );

                setRoomPricingMode(
                    property.roomPricingMode === "INDIVIDUAL"
                        ? "INDIVIDUAL"
                        : "COMMON"
                );

                setRooms(
                    (property.rentalUnits ?? [])
                        .filter((unit: {
                            id: string;
                            name: string;
                            description?: string | null;
                            rent: string | number;
                            area?: number | null;
                            maxOccupants?: number | null;
                        }) => unit.name !== "Entire Property" ||
                            property.rentalMode === "INDIVIDUAL_ROOMS")
                        .map((unit: {
                            id: string;
                            name: string;
                            description?: string | null;
                            rent: string | number;
                            area?: number | null;
                            maxOccupants?: number | null;
                        }) => ({
                            clientId: crypto.randomUUID(),
                            id: unit.id,
                            name: unit.name,
                            description: unit.description ?? "",
                            rent: String(unit.rent),
                            area: String(unit.area ?? ""),
                            maxOccupants: String(unit.maxOccupants ?? "1"),
                        }))
                );
                setImages(
                    (property.images ?? []).map((image: PropertyImage) => ({
                        id: image.id,
                        preview: image.url,
                    }))
                );
            } catch (error) {
                if (active) {
                    setPageError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load property."
                    );
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        loadProperty();

        return () => {
            active = false;
        };
    }, [propertyId]);

    const updateField = (
        key: keyof PropertyForm,
        value: string
    ) => {
        setForm((current) => ({
            ...current,
            [key]: value,
        }));

        setAssessment(null);

        setErrors((current) => ({
            ...current,
            [key]: "",
        }));
    };
    const addRoom = () => {
        if (rooms.length >= 50) {
            toast.error("Maximum 50 rooms allowed.");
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
        key: "name" | "description" | "rent" | "area" | "maxOccupants",
        value: string
    ) => {
        setRooms((current) =>
            current.map((room) =>
                room.clientId === clientId
                    ? { ...room, [key]: value }
                    : room
            )
        );

        setAssessment(null);
    };

    const removeRoom = (clientId: string) => {
        setRooms((current) =>
            current.filter((room) => room.clientId !== clientId)
        );

        setAssessment(null);
    };

    const toggleAmenity = (amenity: string) => {
        setAmenities((current) =>
            current.includes(amenity)
                ? current.filter((item) => item !== amenity)
                : [...current, amenity]
        );

        setAssessment(null);
    };


    const validate = () => {
        const next: Record<string, string> = {};

        if (form.title.trim().length < 5) {
            next.title = "Enter a descriptive property title.";
        }

        if (form.locality.trim().length < 3) {
            next.locality = "Enter the property locality.";
        }

        if (
            rentalMode === "ENTIRE_PROPERTY" ||
            roomPricingMode === "COMMON"
        ) {
            if (!form.rent || Number(form.rent) < 1000) {
                next.rent = "Enter a valid monthly rent.";
            }
        }

        if (rentalMode === "INDIVIDUAL_ROOMS") {
            if (rooms.length === 0) {
                next.rooms = "Add at least one room.";
            }

            const names = rooms.map((room) =>
                room.name.trim().toLowerCase()
            );

            if (names.some((name) => !name)) {
                next.rooms = "Every room must have a name.";
            } else if (new Set(names).size !== names.length) {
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
                next.rooms =
                    "Enter a valid monthly rent for every room (minimum ₹1,000).";
            }
            if (
                rooms.some(
                    (room) =>
                        !room.area ||
                        !Number.isInteger(Number(room.area)) ||
                        Number(room.area) <= 0 ||
                        Number(room.area) > Number(form.area)
                )
            ) {
                next.rooms = "Enter a valid room area in sq ft for every room.";
            }

            if (
                rooms.some(
                    (room) =>
                        !room.maxOccupants ||
                        !Number.isInteger(Number(room.maxOccupants)) ||
                        Number(room.maxOccupants) < 1 ||
                        Number(room.maxOccupants) > 20
                )
            ) {
                next.rooms = "Maximum occupancy must be between 1 and 20 for every room.";
            }
        }

        if (!form.area || Number(form.area) < 150) {
            next.area = "Enter a valid area in square feet.";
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
            (
                !Number.isInteger(Number(form.propertyAge)) ||
                Number(form.propertyAge) < 0 ||
                Number(form.propertyAge) > 200
            )
        ) {
            next.propertyAge = "Property age must be between 0 and 200 years.";
        }

        if (
            !["BOTH", "TWO_WHEELER", "FOUR_WHEELER", "NONE"].includes(form.parking)
        ) {
            next.parking = "Select a valid parking option.";
        }

        if (form.description.trim().length < 40) {
            next.description =
                "Description must contain at least 40 characters.";
        }

        setErrors(next);
        return Object.keys(next).length === 0;
    };

const handleImageSelect = (
    event: React.ChangeEvent<HTMLInputElement>
) => {
    const files = Array.from(event.target.files ?? []);

    if (files.length === 0) return;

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
                `${file.name}: Only JPEG, PNG and WebP images are allowed.`
            );
            return false;
        }

        if (file.size === 0 || file.size >= MAX_IMAGE_SIZE) {
            toast.error(
                `${file.name}: Image must be smaller than 1 MB.`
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

    setImages((current) => [
        ...current,
        ...filesToAdd.map((file) => ({
            file,
            preview: URL.createObjectURL(file),
        })),
    ]);

    setAssessment(null);
    event.target.value = "";
};

const removeImage = (index: number) => {
    const image = images[index];
    if (!image) return;

    // Mark existing images for deletion only when Save Changes is clicked.
    if (image.id) {
        setDeletedImageIds((current) => [...current, image.id!]);
    }

    // Revoke the preview URL for newly selected images.
    if (image.file) {
        URL.revokeObjectURL(image.preview);
    }

    // Remove the image from the local form only.
    setImages((current) =>
        current.filter((_, currentIndex) => currentIndex !== index)
    );

    setAssessment(null);
};

    const saveProperty = async () => {
        if (!validate()) return false;

        setSaving(true);
        setAssessment(null);

        try {

            const advertisedRent =
                rentalMode === "INDIVIDUAL_ROOMS" &&
                    roomPricingMode === "INDIVIDUAL"
                    ? Math.min(...rooms.map((room) => Number(room.rent)))
                    : Number(form.rent);

            const payload = {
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
                propertyAge: form.propertyAge === ""
                    ? null
                    : Number(form.propertyAge),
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
                `/api/properties/${propertyId}`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to save property.");
            }

            const savedUnits = data.property?.rentalUnits ?? [];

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
            // Delete existing images only after the property details are saved.
for (const imageId of deletedImageIds) {
    const deleteResponse = await fetch(
        `/api/properties/${propertyId}/images`,
        {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageId }),
        }
    );

    const deleteData = await deleteResponse.json();

    if (!deleteResponse.ok) {
        throw new Error(
            deleteData.message || "Unable to delete removed image."
        );
    }

    // Remove successfully deleted IDs from the pending queue.
    setDeletedImageIds((current) =>
        current.filter((id) => id !== imageId)
    );
}

            const newImages = images.filter((image) => image.file);

            for (const [index, image] of newImages.entries()) {
                if (!image.file) continue;

                const formData = new FormData();
                formData.append("file", image.file);
                formData.append(
                    "sortOrder",
                    String(images.indexOf(image))
                );

                const imageResponse = await fetch(
                    `/api/properties/${propertyId}/images`,
                    {
                        method: "POST",
                        body: formData,
                    }
                );

                const imageData = await imageResponse.json();

                if (!imageResponse.ok) {
                    throw new Error(
                        imageData.message || `Unable to upload image ${index + 1}.`
                    );
                }

                setImages((current) =>
                    current.map((item) =>
                        item === image
                            ? {
                                id: imageData.image.id,
                                preview: imageData.image.url,
                            }
                            : item
                    )
                );
            }
            setPropertyStatus("DRAFT");
            setRejectionReason("");

            toast.success("Property details saved.", {
                description: "Generate a fresh assessment before submitting.",
            });

            return true;
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "Unable to save property."
            );
            return false;
        } finally {
            setSaving(false);
        }
    };

    const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        await saveProperty();
    };

    const handleAssess = async () => {
        const saved = await saveProperty();
        if (!saved) return;

        setAssessing(true);

        try {
            const response = await fetch(
                `/api/properties/${propertyId}/assessment`,
                { method: "POST" }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Assessment failed.");
            }

            const result = data.assessment;
            const issues: string[] = [];

            if (images.length < 5) {
                issues.push("At least five property photos are required before submission.");
            }

            if (result.listedRentOutsideRange) {
                issues.push(
                    "Listed rent is outside the estimated range. Admin review will be required."
                );
            }

            if (amenities.length < 3) {
                issues.push("Add more relevant property amenities.");
            }

            if (form.description.trim().length < 140) {
                issues.push("Expand the description with more property details.");
            }

            setAssessment({
                score: result.trustScore,
                scoreStatus: result.scoreStatus,
                availableWeight: result.availableWeight,
                signals: result.signals,
                issues,
                estimate: result.estimate,
                listed:
                    rentalMode === "INDIVIDUAL_ROOMS" &&
                        roomPricingMode === "INDIVIDUAL"
                        ? Math.min(...rooms.map((room) => Number(room.rent)))
                        : Number(form.rent),
            });

            toast.success(
                `Listing Reliability Score: ${result.trustScore}/100`,
                {
                    description:
                        result.scoreStatus === "PROVISIONAL"
                            ? "Assessment is provisional. Manual price review is recommended."
                            : "Assessment generated successfully.",
                }
            );
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "Assessment failed."
            );
        } finally {
            setAssessing(false);
        }
    };

    const handleSubmitForReview = async () => {
        if (!assessment) {
            toast.error("Generate a current Listing Reliability Assessment first.");
            return;
        }

        setSubmitting(true);

        try {
            const response = await fetch(
                `/api/properties/${propertyId}/submit`,
                { method: "POST" }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to submit property.");
            }

            setSubmitted(true);
            toast.success("Property submitted for Admin review.");
            router.refresh();
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "Submission failed."
            );
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <Loader2 className="size-7 animate-spin" />
            </div>
        );
    }

    if (pageError) {
        return (
            <div className="mx-auto max-w-2xl p-8 text-center">
                <h2 className="text-xl font-semibold">Unable to edit property</h2>
                <p className="mt-2 text-sm text-muted-foreground">{pageError}</p>
                <Button className="mt-5">
                    <Link href="/dashboard/landlord">Back to dashboard</Link>
                </Button>
            </div>
        );
    }

    return (
        <DashboardShell
            role="Landlord"
            title="Edit property"
            subtitle="Update your listing details, save changes and generate a fresh Listing Reliability Assessment before resubmission."
            nav={[
                { label: "Overview", href: "/dashboard/landlord" },
                { label: "Add Property", href: "/dashboard/landlord/add" },
                { label: "Properties", href: "/dashboard/landlord" },
            ]}
            actions={
                <Button variant="outline">
                    <Link href={`/dashboard/landlord/properties/${propertyId}`}>
                        Back to property
                    </Link>
                </Button>
            }
        >
            {propertyStatus === "REJECTED" && (
                <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5">
                    <h2 className="font-semibold text-destructive">
                        Property rejected by Admin
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground">
                        Review the feedback below, correct the property details,
                        save your changes and generate a fresh Trust Score.
                    </p>

                    {rejectionReason && (
                        <div className="mt-3 rounded-lg bg-background p-3">
                            <p className="text-xs font-medium text-muted-foreground">
                                Admin's rejection reason
                            </p>
                            <p className="mt-1 text-sm">{rejectionReason}</p>
                        </div>
                    )}
                </div>
            )}
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
                <form
                    onSubmit={handleSave}
                    className="surface-panel space-y-5 p-6 sm:p-7"
                >
                    <FormField label="Property title" error={errors.title}>
                        <Input
                            value={form.title}
                            onChange={(e) => updateField("title", e.target.value)}
                        />
                    </FormField>

                    <Panel
                        title="Rental configuration"
                        description="Choose whether you are renting the entire property or individual rooms."
                    >
                        <div className="grid gap-5 sm:grid-cols-2">
                            <FormField label="Rental type">
                                <Select
                                    value={rentalMode}
                                    onValueChange={(value) => {
                                        if (!value) return;

                                        const mode = value as RentalMode;
                                        setRentalMode(mode);
                                        setAssessment(null);

                                        if (mode === "INDIVIDUAL_ROOMS" && rooms.length === 0) {
                                            setRooms([{
                                                clientId: crypto.randomUUID(),
                                                name: "",
                                                description: "",
                                                rent: "",
                                                area: "",
                                                maxOccupants: "1",
                                            }]);
                                        }
                                    }}
                                >
                                    <SelectTrigger><SelectValue /></SelectTrigger>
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
                                <FormField label="Room pricing mode">
                                    <Select
                                        value={roomPricingMode}
                                        onValueChange={(value) => {
                                            if (!value) return;
                                            setRoomPricingMode(value as RoomPricingMode);
                                            setAssessment(null);
                                        }}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="COMMON">Common Pricing</SelectItem>
                                            <SelectItem value="INDIVIDUAL">Individual Pricing</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </FormField>
                            )}
                        </div>

                        {rentalMode === "INDIVIDUAL_ROOMS" && (
                            <Panel
                                title="Room details"
                                description="Manage the rentable rooms in this property."
                            >
                                <div className="space-y-4">
                                    {rooms.map((room, index) => (
                                        <div
                                            key={room.clientId}
                                            className="space-y-3 rounded-xl border p-4"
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
                                                            event.target.value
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
                                                            event.target.value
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
                                                                event.target.value.replace(/[^0-9]/g, "")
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

                    </Panel>


                    <div className="grid gap-5 sm:grid-cols-2">
                        <FormField label="Property type">
                            <Select
                                value={form.type}
                                onValueChange={(value) => value && updateField("type", value)}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {PROPERTY_TYPES.map((item) => (
                                        <SelectItem key={item} value={item}>{item}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </FormField>

                        <FormField label="City">
                            <Select
                                value={form.city}
                                onValueChange={(value) => value && updateField("city", value)}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {CITIES.map((item) => (
                                        <SelectItem key={item} value={item}>{item}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </FormField>

                        <FormField label="Locality" error={errors.locality}>
                            <Select
                                value={form.locality}
                                onValueChange={(value) => {
                                    if (value) updateField("locality", value);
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
                                    {form.locality && !localities.includes(form.locality) && (
                                        <SelectItem value={form.locality}>
                                            {form.locality} (Current locality)
                                        </SelectItem>
                                    )}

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
                                            ? "Common monthly rent per Room (₹)"
                                            : "Monthly rent (₹)"
                                    }
                                    error={errors.rent}
                                >
                                    <Input
                                        inputMode="numeric"
                                        value={form.rent}
                                        onChange={(e) =>
                                            updateField("rent", e.target.value.replace(/[^0-9]/g, ""))
                                        }
                                    />
                                </FormField>
                            )}

                        <FormField label="Area (sq ft)" error={errors.area}>
                            <Input
                                inputMode="numeric"
                                value={form.area}
                                onChange={(e) =>
                                    updateField("area", e.target.value.replace(/[^0-9]/g, ""))
                                }
                            />
                        </FormField>

                        <FormField label="Furnishing">
                            <Select
                                value={form.furnishing}
                                onValueChange={(value) =>
                                    value && updateField("furnishing", value)
                                }
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {FURNISHING.map((item) => (
                                        <SelectItem key={item} value={item}>{item}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </FormField>

                        <FormField label="Bedrooms">
                            <Select
                                value={form.beds}
                                onValueChange={(value) => value && updateField("beds", value)}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {["1", "2", "3", "4", "5"].map((item) => (
                                        <SelectItem key={item} value={item}>{item} BHK</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </FormField>

                        <FormField label="Bathrooms">
                            <Select
                                value={form.baths}
                                onValueChange={(value) => value && updateField("baths", value)}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {["1", "2", "3", "4"].map((item) => (
                                        <SelectItem key={item} value={item}>{item}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </FormField>
                    </div>
                    <FormField label="Floor number" error={errors.floor}>
                        <Input
                            type="number"
                            min="0"
                            max="200"
                            step="1"
                            value={form.floor}
                            placeholder="Enter floor number"
                            onChange={(e) =>
                                updateField("floor", e.target.value.replace(/[^0-9]/g, ""))
                            }
                        />
                    </FormField>

                    <FormField label="Property age (years)" error={errors.propertyAge}>
                        <Input
                            type="number"
                            min="0"
                            max="200"
                            step="1"
                            value={form.propertyAge}
                            placeholder="Optional"
                            onChange={(e) =>
                                updateField("propertyAge", e.target.value.replace(/[^0-9]/g, ""))
                            }
                        />
                    </FormField>

                    <FormField label="Parking availability" error={errors.parking}>
                        <Select
                            value={form.parking}
                            onValueChange={(value) => value && updateField("parking", value)}
                        >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="BOTH">Two-wheeler and four-wheeler</SelectItem>
                                <SelectItem value="TWO_WHEELER">Two-wheeler only</SelectItem>
                                <SelectItem value="FOUR_WHEELER">Four-wheeler only</SelectItem>
                                <SelectItem value="NONE">No parking</SelectItem>
                            </SelectContent>
                        </Select>
                    </FormField>

                    <FormField label="Amenities">
                        <div className="flex flex-wrap gap-2">
                            {AMENITIES.map((amenity) => {
                                const active = amenities.includes(amenity);

                                return (
                                    <label
                                        key={amenity}
                                        className={cn(
                                            "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs",
                                            active
                                                ? "border-primary/40 bg-accent"
                                                : "border-border bg-card"
                                        )}
                                    >
                                        <Checkbox
                                            checked={active}
                                            onCheckedChange={() => toggleAmenity(amenity)}
                                        />
                                        {amenity}
                                    </label>
                                );
                            })}
                        </div>
                    </FormField>

                    <FormField label="Description" error={errors.description}>
                        <Textarea
                            rows={5}
                            value={form.description}
                            onChange={(e) => updateField("description", e.target.value)}
                        />
                    </FormField>

                    <FormField label="Property images">
                        <div className="flex flex-wrap gap-3">
                            {images.map((image, index) => (
                                <div
                                    key={image.id ?? image.preview}
                                    className="relative size-24 overflow-hidden rounded-lg border"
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
                                    onClick={() => fileInputRef.current?.click()}
                                    className="grid size-24 place-items-center rounded-lg border border-dashed"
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

                    {submitted ? (
                        <div className="rounded-lg border p-4 text-center">
                            <ShieldCheck className="mx-auto mb-2 size-6" />
                            <p className="font-semibold">Submitted for Admin review</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <Button type="submit" className="w-full" disabled={saving || assessing || submitting}>
                                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                                Save Changes
                            </Button>

                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                disabled={saving || assessing || submitting}
                                onClick={handleAssess}
                            >
                                {assessing ? (
                                    <Loader2 className="size-4 animate-spin" />
                                ) : (
                                    <ShieldCheck className="size-4" />
                                )}
                                Reassess Property
                            </Button>

                            {assessment && (
                                <Button
                                    type="button"
                                    className="w-full"
                                    disabled={saving || assessing || submitting}
                                    onClick={handleSubmitForReview}
                                >
                                    {submitting ? "Submitting…" : "Submit for Review"}
                                </Button>
                            )}
                        </div>
                    )}
                </form>

                <div className="lg:sticky lg:top-24">
                    {assessment ? (
                        <AssessmentPanel assessment={assessment} />
                    ) : (
                        <Panel
                            title="Listing Reliability Assessment"
                            description="Save your changes, then generate a fresh assessment."
                        >
                            <Disclaimer>
                                Any property changes invalidate the previous assessment.
                                A minimum of five property photos is required before submission.
                                The assessment does not verify landlord identity, property
                                ownership, legal title, physical address, or photo authenticity.
                            </Disclaimer>
                        </Panel>
                    )}
                </div>
            </div>
        </DashboardShell>
    );
}
