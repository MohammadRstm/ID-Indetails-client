import { toast } from "@/shared/components/Feedback/toast";
import { WhenWindow } from "../posts/ApprovalWindows";
import { whenText } from "../posts/postRules";
import { useMovePost } from "../posts/postsApi";
import type { CalendarPost } from "./calendarApi";

/** Gives a post another date and time without dragging it. Whoever publishes sets the time; anyone else asks for it. */
export default function MoveWindow({ item, publishes, onClose }: { item: CalendarPost; publishes: boolean; onClose: () => void }) {
    const move = useMovePost();
    return (
        <WhenWindow title="Move post" confirm="Move" required
            intro={publishes ? "When should it go out instead?" : "When would you like it to go out instead? It waits for approval at the new time."}
            initial={item.at} pending={move.isPending} error={move.error}
            onConfirm={(instant) => move.mutate({ id: item.id, scheduledAt: instant!, publishes }, {
                onSuccess: (post) => {
                    toast(publishes
                        ? { text: "Post moved", sub: post.scheduledAt ? whenText(post.scheduledAt) : undefined, icon: "calendar" }
                        : { text: "New time asked for", sub: "The post waits for approval at the new time.", icon: "clock" });
                    onClose();
                },
            })}
            onClose={onClose} />
    );
}
