import { useState } from "react";
import { Alert, DropZone, useToast, type SortedFiles } from "@eqtylab/equality";

type Variant = "default" | "accept" | "multiple" | "no-button";

const PROPS: Record<Variant, Partial<React.ComponentProps<typeof DropZone>>> = {
  default: { title: "Drag a file here" },
  accept: {
    title: "Drag an image here",
    description: "PNG, JPEG or SVG",
    accept: ".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml",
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
  const { toast } = useToast();
  const [added, setAdded] = useState<File[]>([]);

  const handleFiles = ({ accepted, rejection }: SortedFiles) => {
    setAdded(accepted);
    if (rejection) {
      toast({ id: "drop-zone-rejected", variant: "danger", title: rejection });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <DropZone
        title="Drag a file here"
        {...PROPS[variant]}
        onFiles={handleFiles}
      />
      {added.length > 0 && (
        <Alert
          variant="success"
          title={added.length === 1 ? "File added" : "Files added"}
          description={added.map((file) => file.name).join(", ")}
        />
      )}
    </div>
  );
};
