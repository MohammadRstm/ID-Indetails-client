import { useEffect, type ComponentProps } from "react";
import type EditorCanvas from "./EditorCanvas";
import { seen } from "./editorSeen";

/**
 * Stands in for the real editor in tests: it needs a real canvas, which jsdom hasn't. It records how it was started
 * and has buttons for what the person does in the editor.
 */
export default function EditorStub(props: ComponentProps<typeof EditorCanvas>) {
    useEffect(() => { seen.props = props; });
    return (
        <div data-testid="editor-stub">
            <button type="button" onClick={() => props.onModify({ touched: true })}>Mock change</button>
            <button type="button" onClick={() => void props.onSave({
                dataUrl: "data:image/jpeg;base64,/9j/4AAQ", width: 1080, height: 1350,
                state: { adjustments: { crop: { ratio: 0.8 } }, annotations: { watermark: { name: "Image", image: { src: "blob:logo" } } }, imgSrc: "https://files.example/source.jpg" },
            })}>Mock save</button>
            <button type="button" onClick={() => props.onClose(false)}>Mock close</button>
        </div>
    );
}
