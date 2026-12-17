import { useState } from "react";
import { Alert, DropZone, useToast, type SortedFiles } from "@eqtylab/equality";

type Variant =
  | "default"
  | "accept"
  | "multiple"
  | "directory"
  | "no-button"
  | "disabled";

const MAX_LISTED = 5;

const PROPS: Record<Variant, Partial<React.ComponentProps<typeof DropZone>>> = {
  default: { title: "Drag a file here" },
  accept: {
    title: "Drag an image here",
    description: "PNG, JPEG or SVG",
    accept: ".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml",
    typeErrorMessage: "Only PNG, JPEG and SVG images can be used.",
  },
  multiple: {
    title: "Drag files or folders here",
    uploadButtonLabel: "Choose Files",
    multiple: true,
  },
  directory: { title: "Drag a folder here", directory: true },
  "no-button": { title: "Drag a file here", showUploadButton: false },
  disabled: { title: "Drag a file here", disabled: true },
};

const listFiles = (files: File[]) => {
  const paths = files
    .slice(0, MAX_LISTED)
    .map((file) => file.webkitRelativePath || file.name)
    .join(", ");
  const more = files.length - MAX_LISTED;
  return more > 0 ? `${paths}, and ${more.toLocaleString()} more` : paths;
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
          description={listFiles(added)}
        />
      )}
    </div>
  );
};
