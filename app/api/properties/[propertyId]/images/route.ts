
import { requireRole } from "@/lib/auth/authorization";
import prisma from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { fileTypeFromBuffer } from "file-type";
type RouteContext = {
    params: Promise<{
        propertyId: string;
    }>;
};

// ADD PROPERTY IMAGE

export async function POST(
    req: Request,
    context: RouteContext
) {
    let uploadedStorageKey: string | null = null;

    try {
        const { user, error } = await requireRole(["LANDLORD"]);

        if (error === "UNAUTHORIZED") {
            return NextResponse.json(
                { message: "Authentication required." },
                { status: 401 }
            );
        }

        if (error === "FORBIDDEN") {
            return NextResponse.json(
                { message: "Only landlords can upload images." },
                { status: 403 }
            );
        }

        const { propertyId } = await context.params;

        const property = await prisma.property.findFirst({
            where: {
                id: propertyId,
                ownerId: user.id,
                status: {
                    in: ["DRAFT", "REJECTED"],
                },
            },
            select: { id: true },
        });

        if (!property) {
            return NextResponse.json(
                { message: "Editable property not found or access denied." },
                { status: 404 }
            );
        }

        const formData = await req.formData();
        const file = formData.get("file");
        const sortOrder = Number(formData.get("sortOrder") ?? 0);
        const MAX_IMAGES_PER_PROPERTY = 15;
        const MAX_IMAGE_SIZE = 1 * 1024 * 1024;

        if (!(file instanceof File)) {
            return NextResponse.json(
                { message: "An image file is required." },
                { status: 400 }
            );
        }
          if (
            !Number.isInteger(sortOrder) ||
            sortOrder < 0 ||
            sortOrder > 14
        ) {
            return NextResponse.json(
                { message: "Image sort order must be between 0 and 14." },
                { status: 400 },
            );
        }

        if (file.size === 0 || file.size >= MAX_IMAGE_SIZE) {
            return NextResponse.json(
                { message: "Each image must be less than 1 MB." },
                { status: 400 }
            );
        }
        const allowedImageTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
        ];

        const fileBuffer = Buffer.from(await file.arrayBuffer());
        const detectedType = await fileTypeFromBuffer(fileBuffer);

        if (
            !detectedType ||
            !allowedImageTypes.includes(detectedType.mime) ||
            detectedType.mime !== file.type
        ) {
            return NextResponse.json(
                { message: "Invalid image content. Only genuine JPEG, PNG and WebP images are allowed." },
                { status: 400 }
            );
        }


        const existingImageCount = await prisma.propertyImage.count({
            where: { propertyId },
        });

        if (existingImageCount >= MAX_IMAGES_PER_PROPERTY) {
            return NextResponse.json(
                { message: "A property can have a maximum of 15 images." },
                { status: 409 }
            );
        }

      

        const extension = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
        }[detectedType.mime];

        const storageKey = `${propertyId}/${crypto.randomUUID()}.${extension}`;
        uploadedStorageKey = storageKey;

        const supabase = createSupabaseAdminClient();

        const { error: uploadError } = await supabase.storage
            .from("property-images")
            .upload(storageKey, fileBuffer, {
                cacheControl: "3600",
                upsert: false,
                contentType: detectedType.mime,
            });

        if (uploadError) {
            console.error("Supabase upload failed:", uploadError);

            return NextResponse.json(
                { message: "Supabase Storage upload failed." },
                { status: 500 }
            );
        }

        const { data } = supabase.storage
            .from("property-images")
            .getPublicUrl(storageKey);

        const image = await prisma.$transaction(async (tx) => {
            const lockedProperties = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "Property"
    WHERE "id" = ${propertyId}
      AND "ownerId" = ${user.id}
      AND "status" IN ('DRAFT', 'REJECTED')
    FOR UPDATE
`;

            if (lockedProperties.length === 0) {
                throw new Error("PROPERTY_NOT_EDITABLE");
            }

            const editableProperty = lockedProperties[0];

            const imageCount = await tx.propertyImage.count({
                where: { propertyId: editableProperty.id },
            });

            if (imageCount >= MAX_IMAGES_PER_PROPERTY) {
                throw new Error("IMAGE_LIMIT_REACHED");
            }

            const savedImage = await tx.propertyImage.create({
                data: {
                    propertyId: editableProperty.id,
                    url: data.publicUrl,
                    storageKey,
                    sortOrder,
                },
            });

            await tx.property.update({
                where: { id: editableProperty.id },
                data: { updatedAt: new Date() },
            });

            return savedImage;
        });


        return NextResponse.json(
            {
                message: "Property image uploaded successfully.",
                image,
            },
            { status: 201 }
        );

    } catch (error) {
        console.error("Property image upload error:", error);

        if (uploadedStorageKey) {
            try {
                const supabase = createSupabaseAdminClient();

                await supabase.storage
                    .from("property-images")
                    .remove([uploadedStorageKey]);
            } catch (cleanupError) {
                console.error("Storage cleanup failed:", cleanupError);
            }
        }
        if (error instanceof Error && error.message === "PROPERTY_NOT_EDITABLE") {
            return NextResponse.json(
                { message: "This property can no longer be edited." },
                { status: 409 }
            );
        }
        if (error instanceof Error && error.message === "IMAGE_LIMIT_REACHED") {
            return NextResponse.json(
                { message: "A property can have a maximum of 15 images." },
                { status: 409 }
            );
        }

        return NextResponse.json(
            { message: "Unable to upload property image." },
            { status: 500 }
        );
    }
}


// DELETE PROPERTY IMAGE
export async function DELETE(
    req: Request,
    context: RouteContext
) {
    try {
        const { user, error } = await requireRole(["LANDLORD"]);

        if (error === "UNAUTHORIZED") {
            return NextResponse.json(
                { error: "Authentication required" },
                { status: 401 }
            );
        }

        if (error === "FORBIDDEN") {
            return NextResponse.json(
                { message: "Only landlords can delete property images." },
                { status: 403 }
            );
        }

        const { propertyId } = await context.params;
        let body: unknown;

        try {
            body = await req.json();
        } catch {
            return NextResponse.json(
                { message: "Invalid JSON request body." },
                { status: 400 }
            );
        }

        if (
            typeof body !== "object" ||
            body === null ||
            Array.isArray(body) ||
            !("imageId" in body) ||
            typeof body.imageId !== "string" ||
            !body.imageId.trim()
        ) {
            return NextResponse.json(
                { message: "A valid image ID is required." },
                { status: 400 }
            );
        }

        const imageId = body.imageId.trim();

        const property = await prisma.property.findFirst({
            where: {
                id: propertyId,
                ownerId: user.id,
            },
            select: {
                id: true,
                status: true,
            },
        });

        if (!property) {
            return NextResponse.json(
                { message: "Property not found or you do not have permission to modify it." },
                { status: 404 }
            );
        }

        if (
            property.status !== "DRAFT" &&
            property.status !== "REJECTED"
        ) {
            return NextResponse.json(
                { message: "Images can only be modified on draft or rejected properties." },
                { status: 409 }
            );
        }

        const image = await prisma.propertyImage.findFirst({
            where: {
                id: imageId,
                propertyId: property.id,
            },
        });

        if (!image) {
            return NextResponse.json(
                { message: "Image not found for this property." },
                { status: 404 }
            );
        }

        // Delete the stored file when it has a Supabase Storage key.

        // Delete the database record first, after rechecking ownership and status.
        await prisma.$transaction(async (tx) => {
            // Lock the parent property row.
            const lockedProperties = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "Property"
    WHERE "id" = ${property.id}
      AND "ownerId" = ${user.id}
      AND "status" IN ('DRAFT', 'REJECTED')
    FOR UPDATE
  `;

            if (lockedProperties.length !== 1) {
                throw new Error("PROPERTY_NOT_EDITABLE");
            }

            // Verify that the image still belongs to this property.
            const currentImage = await tx.propertyImage.findFirst({
                where: {
                    id: image.id,
                    propertyId: property.id,
                },
            });

            if (!currentImage) {
                throw new Error("IMAGE_NOT_FOUND");
            }

            // Delete the database record.
            await tx.propertyImage.delete({
                where: {
                    id: currentImage.id,
                },
            });

            // Invalidate the previous assessment.
            await tx.property.update({
                where: {
                    id: property.id,
                },
                data: {
                    updatedAt: new Date(),
                },
            });
        });

        // Remove the physical file only after the database transaction succeeds.
        if (image.storageKey) {
            const supabase = createSupabaseAdminClient();

            const { error: storageError } = await supabase.storage
                .from("property-images")
                .remove([image.storageKey]);

            if (storageError) {
                console.error(
                    "Image database record deleted, but Supabase cleanup failed:",
                    storageError
                );

                // The database no longer references this image.
                // Storage cleanup can be retried separately.
                return NextResponse.json({
                    message: "Image removed from the property. Storage cleanup is pending.",
                    imageId: image.id,
                    cleanupPending: true,
                });
            }
        }

        return NextResponse.json({
            message: "Property image deleted successfully.",
            imageId: image.id,
            cleanupPending: false,
        });

    } catch (error) {
        if (error instanceof Error && error.message === "PROPERTY_NOT_EDITABLE") {
            return NextResponse.json(
                { message: "This property can no longer be edited." },
                { status: 409 }
            );
        }

        if (error instanceof Error && error.message === "IMAGE_NOT_FOUND") {
            return NextResponse.json(
                { message: "Image not found for this property." },
                { status: 404 }
            );
        }
        console.error("Property image deletion error:", error);

        return NextResponse.json(
            { message: "Unable to delete property image." },
            { status: 500 }
        );
    }
}
