import FilerobotImageEditor, { TABS, TOOLS } from "react-filerobot-image-editor";
import { JPEG_QUALITY, STORY_RATIO, type Shape } from "./editorRules";

/** What the editor hands back when its Save is pressed: the picture as a `data:` address, and the editor's own saved state. */
export type EditorResult = { dataUrl: string; width: number; height: number; state: unknown };

type Props = {
    /** The picture to edit (its working copy), which the browser may read. */
    source: string;
    shape: Shape;
    /** The shape the crop starts in, and is locked to when the shape allows one only. */
    ratio: number;
    /** The saved state to carry on from, or null to start fresh. */
    state: unknown | null;
    /** The company logo as an address the page already holds (never a remote one), or null when there is none. */
    logoUrl: string | null;
    onModify: (state: unknown) => void;
    onSave: (result: EditorResult) => void | Promise<void>;
    onClose: (haveNotSavedChanges: boolean) => void;
};

/**
 * The editor of Filerobot Image Editor (MIT), set up for what a post's picture needs: it is loaded only when a picture
 * is being edited, so it is a chunk of its own. Everything that would call another host (its translations, Cloudimage,
 * the AI tab) is off, and so is anything the API can't take: the crop is locked to the shapes a place accepts, and the
 * only picture that can be put on a picture is the company's logo.
 */
export default function EditorCanvas({ source, shape, ratio, state, logoUrl, onModify, onSave, onClose }: Props) {
    const story = shape === "vertical";
    return (
        <FilerobotImageEditor
            source={source}
            // a plain English interface: its translations are otherwise fetched from the library's own server
            useBackendTranslations={false}
            language="en"
            translations={{ uploadWatermark: "Add the company logo", addWatermark: "Add the logo" }}
            useCloudimage={false}
            useAiTab={false}
            savingPixelRatio={4}
            previewPixelRatio={typeof window === "undefined" ? 1 : window.devicePixelRatio || 1}
            defaultSavedImageName="post-picture"
            defaultSavedImageType="jpeg"
            defaultSavedImageQuality={JPEG_QUALITY}
            tabsIds={[TABS.ADJUST, TABS.FINETUNE, TABS.FILTERS, TABS.ANNOTATE, ...(logoUrl ? [TABS.WATERMARK] : [])]}
            defaultTabId={TABS.ADJUST}
            defaultToolId={TOOLS.CROP}
            // the shapes are chosen outside the editor (the crop menu would offer free-form and ellipse shapes the API refuses)
            Crop={{ ratio: story ? STORY_RATIO.ratio : ratio, noPresets: true, minWidth: 100, minHeight: 100 }}
            Image={{ disableUpload: true, gallery: [] }}
            Watermark={{
                hideTextWatermark: true,
                gallery: [],
                // the only picture to add is the company's logo
                onUploadWatermarkImgClick: logoUrl ? () => Promise.resolve({ url: logoUrl, revokeObjectUrl: false }) : undefined,
            }}
            loadableDesignState={state ?? undefined}
            onModify={onModify}
            onSave={(saved, designState) => onSave({ dataUrl: saved.imageBase64 ?? "", width: saved.width ?? 0, height: saved.height ?? 0, state: designState })}
            onClose={(_reason, unsaved) => onClose(!!unsaved)}
            avoidChangesNotSavedAlertOnLeave
            observePluginContainerSize
        />
    );
}
