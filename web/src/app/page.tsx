import StudioShell from "@/components/StudioShell";
import { promptEngineConfig } from "@/lib/config";

export default function HomePage() {
  return <StudioShell config={promptEngineConfig} />;
}
