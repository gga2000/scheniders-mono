"use client";

import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import { useEffect, useCallback } from "react";
import { useLanguage } from "@/hooks/use-language";
import {
    Bold,
    Italic,
    Underline as UnderlineIcon,
    Strikethrough,
    Heading2,
    Heading3,
    List,
    ListOrdered,
    Link as LinkIcon,
    Unlink,
    AlignLeft,
    AlignCenter,
    AlignRight,
    RemoveFormatting,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { boxFocus } from "./editor-card";

interface RichTextEditorProps {
    value: string;
    onChange: (html: string) => void;
    placeholder?: string;
    className?: string;
    /** Id of the visible label that names the text area. */
    labelledBy?: string;
    /** False: the text reads but cannot change, and the toolbar is gone (a viewer's editor). */
    editable?: boolean;
}

export function RichTextEditor({ value, onChange, placeholder = "Write your product description...", className, labelledBy, editable = true }: RichTextEditorProps) {
    const editor = useEditor({
        immediatelyRender: false,
        editable,
        extensions: [
            StarterKit.configure({
                heading: {
                    levels: [2, 3],
                },
            }),
            Underline,
            Link.configure({
                openOnClick: false,
                HTMLAttributes: {
                    class: "text-blue-600 underline cursor-pointer dark:text-blue-300",
                },
            }),
            Placeholder.configure({
                placeholder,
            }),
            TextAlign.configure({
                types: ["heading", "paragraph"],
            }),
        ],
        content: value,
        onUpdate: ({ editor }) => {
            onChange(editor.getHTML());
        },
        editorProps: {
            attributes: {
                // Each line takes its own direction (Arabic punctuation lands at the right end), left-aligned like the page.
                class: "prose prose-sm max-w-none min-h-[200px] px-4 py-3 outline-none! text-left text-foreground",
                dir: "auto",
                role: "textbox",
                "aria-multiline": "true",
                ...(labelledBy ? { "aria-labelledby": labelledBy } : {}),
            },
        },
    });

    useEffect(() => {
        if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
    }, [editor, editable]);

    // Sync external value changes (e.g., draft restore)
    useEffect(() => {
        if (editor && value !== editor.getHTML()) {
            editor.commands.setContent(value, { emitUpdate: false });
        }
    }, [value, editor]);

    if (!editor) {
        return (
            <div className="w-full min-h-[250px] bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl animate-pulse" />
        );
    }

    return (
        <div className={cn("border border-[var(--card-border)] rounded-xl overflow-hidden bg-[var(--card-bg)] transition-all", boxFocus, className)}>
            {editable && <EditorToolbar editor={editor} />}
            <EditorContent editor={editor} />
        </div>
    );
}

function EditorToolbar({ editor }: { editor: Editor }) {
    const { t } = useLanguage();
    const setLink = useCallback(() => {
        const previousUrl = editor.getAttributes("link").href;
        const url = window.prompt(t("rte.urlPrompt"), previousUrl);

        if (url === null) return; // cancelled
        if (url === "") {
            editor.chain().focus().extendMarkRange("link").unsetLink().run();
            return;
        }

        editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }, [editor, t]);

    return (
        <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-[var(--card-border)] bg-[var(--card-bg)]">
            {/* Text formatting */}
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleBold().run()}
                active={editor.isActive("bold")}
                title={t("rte.bold")}
            >
                <Bold className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleItalic().run()}
                active={editor.isActive("italic")}
                title={t("rte.italic")}
            >
                <Italic className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                active={editor.isActive("underline")}
                title={t("rte.underline")}
            >
                <UnderlineIcon className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleStrike().run()}
                active={editor.isActive("strike")}
                title={t("rte.strike")}
            >
                <Strikethrough className="w-4 h-4" />
            </ToolbarButton>

            <ToolbarDivider />

            {/* Headings */}
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                active={editor.isActive("heading", { level: 2 })}
                title={t("rte.h2")}
            >
                <Heading2 className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                active={editor.isActive("heading", { level: 3 })}
                title={t("rte.h3")}
            >
                <Heading3 className="w-4 h-4" />
            </ToolbarButton>

            <ToolbarDivider />

            {/* Lists */}
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                active={editor.isActive("bulletList")}
                title={t("rte.bullets")}
            >
                <List className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                active={editor.isActive("orderedList")}
                title={t("rte.numbered")}
            >
                <ListOrdered className="w-4 h-4" />
            </ToolbarButton>

            <ToolbarDivider />

            {/* Links */}
            <ToolbarButton
                onClick={setLink}
                active={editor.isActive("link")}
                title={t("rte.addLink")}
            >
                <LinkIcon className="w-4 h-4" />
            </ToolbarButton>
            {editor.isActive("link") && (
                <ToolbarButton
                    onClick={() => editor.chain().focus().unsetLink().run()}
                    title={t("rte.removeLink")}
                >
                    <Unlink className="w-4 h-4" />
                </ToolbarButton>
            )}

            <ToolbarDivider />

            {/* Alignment */}
            <ToolbarButton
                onClick={() => editor.chain().focus().setTextAlign("left").run()}
                active={editor.isActive({ textAlign: "left" })}
                title={t("rte.alignLeft")}
            >
                <AlignLeft className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().setTextAlign("center").run()}
                active={editor.isActive({ textAlign: "center" })}
                title={t("rte.alignCenter")}
            >
                <AlignCenter className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
                onClick={() => editor.chain().focus().setTextAlign("right").run()}
                active={editor.isActive({ textAlign: "right" })}
                title={t("rte.alignRight")}
            >
                <AlignRight className="w-4 h-4" />
            </ToolbarButton>

            <ToolbarDivider />

            {/* Clear */}
            <ToolbarButton
                onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
                title={t("rte.clear")}
            >
                <RemoveFormatting className="w-4 h-4" />
            </ToolbarButton>
        </div>
    );
}

function ToolbarButton({
    onClick,
    active,
    title,
    children,
}: {
    onClick: () => void;
    active?: boolean;
    title: string;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            aria-label={title}
            aria-pressed={active ?? undefined}
            className={cn(
                "p-1.5 rounded-lg transition-colors max-md:grid max-md:h-11 max-md:w-11 max-md:place-items-center max-md:[&_svg]:h-5 max-md:[&_svg]:w-5",
                active
                    ? "bg-[var(--pastel-yellow)] text-amber-900"
                    : "text-muted hover:text-foreground hover:bg-[var(--background)]"
            )}
        >
            {children}
        </button>
    );
}

function ToolbarDivider() {
    return <div className="w-px h-5 bg-[var(--card-border)] mx-1 max-md:hidden" />;
}
