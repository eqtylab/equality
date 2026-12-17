import { useState } from "react";
import { Alert, DropZone, type SortedFiles } from "@eqtylab/equality";

type Variant = "default" | "accept" | "multiple" | "no-button";

const PROPS: Record<Variant, Partial<React.ComponentProps<typeof DropZone>>> = {
  default: { title: "Drag a file here" },
  accept: {
    title: "Drag an image here",
    description: "PNG, JPEG or SVG",
    accept: "image/png,image/jpeg,.svg",
    typeErrorMessage: "Only PNG, JPEG and SVG images can be used.",
  },
  multiple: {
    title: "Drag files here",
    uploadButtonLabel: "Choose Files",
    multiple: true,
  },
  "no-button": { title: "Drag a file here", showUploadButton: false },
};

export const DropZoneDemo = ({
  variant = "default",
}: {
  variant?: Variant;
}) => {
  const [files, setFiles] = useState<SortedFiles | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <DropZone
        title="Drag a file here"
        {...PROPS[variant]}
        onFiles={setFiles}
      />
      {files && files.accepted.length > 0 && (
        <Alert
          variant="success"
          title={files.accepted.length === 1 ? "File added" : "Files added"}
          description={files.accepted.map((file) => file.name).join(", ")}
        />
      )}
      {files?.rejection && <Alert variant="danger" title={files.rejection} />}
    </div>
  );
};
