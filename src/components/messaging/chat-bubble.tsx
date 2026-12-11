import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/utils";

interface ChatBubbleProps {
  message: string;
  senderName: string;
  senderAvatar?: string | null;
  timestamp: Date | string;
  isCurrentUser: boolean;
  showSenderInfo?: boolean;
}

export function ChatBubble({
  message,
  senderName,
  senderAvatar,
  timestamp,
  isCurrentUser,
  showSenderInfo = true,
}: ChatBubbleProps) {
  return (
    <div
      className={cn(
        "flex gap-2",
        showSenderInfo ? "mt-3 mb-2" : "mb-2",
        isCurrentUser ? "flex-row-reverse" : "flex-row",
      )}
    >
      {/* Avatar column — preserve width on consecutive bubbles for clean alignment */}
      <div className="w-8 shrink-0" aria-hidden="true">
        {showSenderInfo ? (
          senderAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={senderAvatar}
              alt=""
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white text-xs font-semibold">
              {senderName.charAt(0).toUpperCase()}
            </div>
          )
        ) : null}
      </div>

      {/* Message bubble */}
      <div
        className={cn(
          "flex flex-col max-w-[85%] sm:max-w-[70%]",
          isCurrentUser ? "items-end" : "items-start",
        )}
      >
        {showSenderInfo && (
          <span className="text-xs text-muted-foreground mb-1 px-3">
            {senderName}
          </span>
        )}
        <div
          className={cn(
            "rounded-2xl px-4 py-2.5 text-sm break-words",
            isCurrentUser
              ? "bg-primary text-primary-foreground rounded-tr-sm"
              : "bg-muted text-foreground rounded-tl-sm",
          )}
        >
          <p className="whitespace-pre-wrap">{message}</p>
        </div>
        <span className="text-xs text-muted-foreground mt-1 px-3">
          {formatRelativeTime(timestamp)}
        </span>
      </div>
    </div>
  );
}

