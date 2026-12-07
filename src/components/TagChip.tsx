import { tagUrl } from "@/engine/urls";

export default function TagChip({ tag }: { tag: string }) {
  return (
    <a className="tag-chip" href={tagUrl(tag)}>
      #{tag}
    </a>
  );
}
