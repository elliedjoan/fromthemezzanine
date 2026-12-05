import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Modal, IconButton } from "./ui";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

export function useDashboardInstallControl() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(
    () =>
      matchMedia("(display-mode: standalone)").matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone,
  );
  const [help, setHelp] = useState(false);
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  useEffect(() => {
    const available = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    const complete = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", complete);
    return () => {
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);
  if (installed || (!prompt && !ios)) return null;
  return (
    <>
      <IconButton
        label="Install dashboard"
        onClick={async () => {
          if (!prompt) {
            setHelp(true);
            return;
          }
          try {
            await prompt.prompt();
            await prompt.userChoice;
          } finally {
            setPrompt(null);
          }
        }}
      >
        <Download />
      </IconButton>
      {help && (
        <Modal title="Install dashboard" close={() => setHelp(false)}>
          <p>
            In Safari, open Share, choose Add to Home Screen, turn on Open as
            Web App, then tap Add.
          </p>
        </Modal>
      )}
    </>
  );
}
