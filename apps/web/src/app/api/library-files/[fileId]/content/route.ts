import { NextResponse, type NextRequest } from "next/server";

import { ApiError, forbidden, requireViewer } from "@/lib/api";
import { proxyAsset } from "@/lib/media-proxy";
import { hasGlobalCapability } from "@/lib/permissions";
import { getLibraryFile } from "@/lib/queries/library";
import { staffedCapabilityUnion } from "@/lib/queries/staff";

async function requireLibraryAccess() {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "curriculum.manage", union)) {
    throw forbidden("You do not have access to the content library.");
  }
  return viewer;
}

/** Streams a library file's bytes, behind the library's own permission check. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    await requireLibraryAccess();
    const { fileId } = await params;

    const file = await getLibraryFile(fileId);
    if (!file) {
      return NextResponse.json({ error: "No such file." }, { status: 404 });
    }
    if (!file.assetUrl) {
      return NextResponse.json({ error: "That file has no stored asset." }, { status: 404 });
    }

    return await proxyAsset(request, {
      assetUrl: file.assetUrl,
      mime: file.mime,
      fileName: file.fileName || file.title,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
