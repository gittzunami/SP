import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { apiFetch } from "../api";
import { getPref, setPref } from "../core/api/preferences";
import {
  Box, Card, CardContent, Typography, Chip,
  Stack, CircularProgress, IconButton, Tooltip,
  TextField, InputAdornment, useTheme, useMediaQuery,
  Button, Dialog, DialogTitle, DialogContent, DialogActions,
  Snackbar, Alert, MenuItem, Select, InputLabel, FormControl,
  RadioGroup, FormControlLabel, Radio, Divider, Grid, TextareaAutosize,
  Checkbox, ListItemText, OutlinedInput,
} from "@mui/material";

import ArticleIcon        from "@mui/icons-material/Article";
import AutoAwesomeIcon    from "@mui/icons-material/AutoAwesome";
import CalendarTodayIcon  from "@mui/icons-material/CalendarToday";
import ContentCopyIcon    from "@mui/icons-material/ContentCopy";
import CheckIcon          from "@mui/icons-material/Check";
import ChevronLeftIcon    from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon   from "@mui/icons-material/ChevronRight";
import ExpandLessIcon     from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon     from "@mui/icons-material/ExpandMore";
import DeleteOutlineIcon  from "@mui/icons-material/DeleteOutline";
import CloseIcon          from "@mui/icons-material/Close";
import EditIcon           from "@mui/icons-material/Edit";
import SendIcon           from "@mui/icons-material/Send";
import DraftsIcon         from "@mui/icons-material/Drafts";
import CampaignIcon       from "@mui/icons-material/Campaign";
import BarChartIcon       from "@mui/icons-material/BarChart";
import MarkEmailReadIcon  from "@mui/icons-material/MarkEmailRead";
import AccessTimeIcon     from "@mui/icons-material/AccessTime";
import SaveIcon           from "@mui/icons-material/Save";
import LockIcon           from "@mui/icons-material/Lock";
import PeopleIcon         from "@mui/icons-material/People";
import AddIcon            from "@mui/icons-material/Add";
import VisibilityIcon     from "@mui/icons-material/Visibility";
import SearchIcon         from "@mui/icons-material/Search";
import CheckCircleIcon    from "@mui/icons-material/CheckCircle";
import ErrorOutlineIcon   from "@mui/icons-material/ErrorOutline";
import { useAppTheme }    from "../AppThemeContext";




const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

// ── Static newsletter copy & asset URLs — Cloudsfer & Tzunami branding ───────
const CTA_URL = "https://calendly.com/d/d3q6-qmw-zp9/cloudsfer-sales-discovery-call";
const CTA_LABEL = "Schedule a discovery call now";

const CLOUDSFER_LOGO_URL = "https://mcusercontent.com/d7fecba736b28fd3375dbf5c2/images/250b7315-d77b-bfcd-33bf-2c9ae0f7654e.png";
const HEADER_BANNER_URL = "https://mcusercontent.com/d7fecba736b28fd3375dbf5c2/images/cbfb4578-53af-c4de-2ecd-6be9d691cafa.png";
const DIAGRAM_IMAGE_URL = "https://mcusercontent.com/d7fecba736b28fd3375dbf5c2/images/e21ae689-3033-6ed3-508b-8daee09088ff.png";
const CHATGPT_ICON_URL = "https://mcusercontent.com/d7fecba736b28fd3375dbf5c2/images/44a6f208-f81a-4cdc-95b0-16b7544036c6.png";
const GEMINI_ICON_URL = "https://mcusercontent.com/d7fecba736b28fd3375dbf5c2/images/f6532a27-013d-71ec-0f16-e263fe6cf28e.png";
const CLAUDE_ICON_URL = "https://mcusercontent.com/d7fecba736b28fd3375dbf5c2/images/a8b7ef3d-9b9f-1890-a83f-5e16e1fecbdb.png";

const FOOTER_COPYRIGHT = "Copyright © 2026 Cloudsfer / Tzunami Inc., All rights reserved.";
const FOOTER_ADDRESS = "Tzunami Inc., Cloud Migration & Governance";

const PROVIDER_COLORS = {
  openai:    "#10a37f",
  anthropic: "#d97757",
  gemini:    "#4285f4",
};

const stripHtml = (s) => (s ? String(s).replace(/<[^>]+>/g, "").trim() : "");

// ── Build Mailchimp-compatible inline-styled HTML for Gmail paste ──────────────
function buildGmailHtml(newsletter) {
  const c = newsletter?.content || {};
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const rawHeadline = stripHtml(c.email_subject_line || c.headline || newsletter?.title || "Industry Watch Digest");
  const headline = esc(rawHeadline.replace(/\s*—\s*\d{4}-\d{2}-\d{2}.*$/, "").trim() || rawHeadline);

  const fullText = stripHtml(c.full_text || c.body_text || "");
  let paragraphs = [];
  if (fullText) {
    paragraphs = fullText.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  } else {
    for (const k of ["hook_paragraph", "stat_paragraph", "context_paragraph", "solution_paragraph"]) {
      const val = stripHtml(c[k] || "");
      if (val) paragraphs.push(val);
    }
    if (paragraphs.length === 0) {
      const fb = stripHtml(c.answer || c.analyst_note || c.description || "");
      if (fb) paragraphs.push(fb);
      else paragraphs.push("The latest developments and strategic insights in data security, cloud resilience, and governance.");
    }
  }

  const highlight = stripHtml(c.highlight_stat || "");
  const bodyParasHtml = paragraphs.map(p => {
    let inner = esc(p);
    if (highlight && p.toLowerCase().includes(highlight.toLowerCase())) {
      const escapedTarget = highlight.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const parts = p.split(new RegExp(`(${escapedTarget})`, "i"));
      inner = parts.map(part => {
        if (part.toLowerCase() === highlight.toLowerCase()) {
          return `<span style="color:#7FA9E8;font-weight:bold;">${esc(part)}</span>`;
        }
        return esc(part);
      }).join("");
    }
    return `<p style="margin:0 0 14px 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#F2F2F2;text-align:left;font-weight:normal;">${inner}</p>`;
  }).join("\n");

  return `<!doctype html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
    <head>
        <meta charset="UTF-8">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${headline}</title>
    <style type="text/css">
		p{margin:10px 0;padding:0;}
		table{border-collapse:collapse;}
		h1,h2,h3,h4,h5,h6{display:block;margin:0;padding:0;}
		img,a img{border:0;height:auto;outline:none;text-decoration:none;}
		body,#bodyTable,#bodyCell{height:100%;margin:0;padding:0;width:100%;}
		.templateContainer{max-width:600px !important;}
		body,#bodyTable{background-color:#FAFAFA;}
		@media only screen and (min-width:768px){.templateContainer{width:600px !important;}}
		@media only screen and (max-width: 480px){
			body,table,td,p,a,li,blockquote{-webkit-text-size-adjust:none !important;}
			body{width:100% !important;min-width:100% !important;}
			h1{font-size:22px !important;line-height:125% !important;}
		}
    </style>
    </head>
    <body style="margin:0;padding:0;background-color:#FAFAFA;">
        <center>
            <table align="center" border="0" cellpadding="0" cellspacing="0" height="100%" width="100%" id="bodyTable" style="background-color:#FAFAFA;">
                <tr>
                    <td align="center" valign="top" id="bodyCell" style="padding:10px;">
                        <table border="0" cellpadding="0" cellspacing="0" width="100%" class="templateContainer" style="max-width:600px;">
                            <tr>
                                <td valign="top" id="templatePreheader" style="background-color:#FAFAFA;padding:9px 0;">
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td valign="top" style="text-align:center;">
                                                <a href="https://www.cloudsfer.com/?utm_source=mailchimp&utm_medium=email&utm_campaign=cloudsfer-brief&utm_content=logo" target="_blank">
                                                    <img align="center" alt="Cloudsfer" src="${CLOUDSFER_LOGO_URL}" width="564" style="max-width:1128px;display:inline-block;vertical-align:bottom;border:0;" />
                                                </a>
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                            <tr>
                                <td valign="top" id="templateHeader" style="background-color:#FFFFFF;padding:9px 0 0 0;">
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td valign="top" style="text-align:center;">
                                                <img align="center" alt="Industry Watch" src="${HEADER_BANNER_URL}" width="564" style="max-width:1128px;display:inline-block;vertical-align:bottom;border:0;" />
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                            <tr>
                                <td valign="top" id="templateBody" style="background-color:#FFFFFF;padding:0 0 9px 0;">
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td style="padding:9px 18px;">
                                                <table border="0" cellspacing="0" width="100%" style="background-color:#002551;border-radius:4px;">
                                                    <tr>
                                                        <td style="padding:22px 18px;text-align:left;">
                                                            <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#7FA9E8;margin-bottom:12px;">INDUSTRY WATCH</div>
                                                            <h1 style="margin:0 0 14px 0;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:1.2;font-weight:700;color:#FFFFFF;letter-spacing:-0.5px;text-align:left;">${headline}</h1>
                                                            ${bodyParasHtml}
                                                        </td>
                                                    </tr>
                                                </table>
                                            </td>
                                        </tr>
                                    </table>
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td valign="top" style="padding:9px;text-align:center;">
                                                <img align="center" alt="Cloudsfer Backup Workflow" src="${DIAGRAM_IMAGE_URL}" width="564" style="max-width:1128px;display:inline-block;vertical-align:bottom;border:0;" />
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                            <tr>
                                <td valign="top" id="templateFooter" style="background-color:#FAFAFA;padding:9px 0;">
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td style="padding:0 18px 18px 18px;" align="center">
                                                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:separate;border-radius:4px;background-color:#002551;">
                                                    <tr>
                                                        <td align="center" valign="middle" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;padding:18px;">
                                                            <a title="${CTA_LABEL}" href="${CTA_URL}" target="_blank" style="font-weight:bold;letter-spacing:normal;line-height:100%;text-align:center;text-decoration:none;color:#FFFFFF;display:block;">${CTA_LABEL}</a>
                                                        </td>
                                                    </tr>
                                                </table>
                                            </td>
                                        </tr>
                                    </table>
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td style="padding:0 18px 9px 18px;text-align:center;">
                                                <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#002551;margin-bottom:12px;">Ask AI about Cloudsfer</div>
                                                <div style="text-align:center;">
                                                    <a href="https://chatgpt.com/?q=How%20does%20Cloudsfer%20protect%20business%20data%3F" style="display:inline-block;margin:0 4px 8px 4px;padding:8px 16px 8px 10px;background-color:#FFFFFF;border:1px solid #D6E4F5;border-radius:999px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#002551;text-decoration:none;" target="_blank"><img alt="" height="20" src="${CHATGPT_ICON_URL}" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;margin-right:8px;" width="20" />ChatGPT</a>
                                                    <a href="https://www.google.com/search?udm=50&q=How%20does%20Cloudsfer%20protect%20business%20data%3F" style="display:inline-block;margin:0 4px 8px 4px;padding:8px 16px 8px 10px;background-color:#FFFFFF;border:1px solid #D6E4F5;border-radius:999px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#002551;text-decoration:none;" target="_blank"><img alt="" height="20" src="${GEMINI_ICON_URL}" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;margin-right:8px;" width="20" />Gemini</a>
                                                    <a href="https://claude.ai/new?q=How%20does%20Cloudsfer%20protect%20business%20data%3F" style="display:inline-block;margin:0 4px 8px 4px;padding:8px 16px 8px 10px;background-color:#FFFFFF;border:1px solid #D6E4F5;border-radius:999px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#002551;text-decoration:none;" target="_blank"><img alt="" height="20" src="${CLAUDE_ICON_URL}" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;margin-right:8px;" width="20" />Claude</a>
                                                </div>
                                            </td>
                                        </tr>
                                    </table>
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td style="padding:10px 18px 25px;">
                                                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border-top:2px solid #EEEEEE;">
                                                    <tr><td><span></span></td></tr>
                                                </table>
                                            </td>
                                        </tr>
                                    </table>
                                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                        <tr>
                                            <td style="padding:0 18px 9px 18px;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:150%;color:#656565;text-align:center;">
                                                <em>${FOOTER_COPYRIGHT}</em><br />
                                                <strong>Our mailing address is:</strong><br />
                                                ${FOOTER_ADDRESS}
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        </center>
    </body>
</html>`.trim();
}

// ── Copy button — icon only, copies rich HTML for Gmail ──────────────────────
const CopyButton = ({ newsletter }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const html = buildGmailHtml(newsletter);
      if (window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }) }),
        ]);
      } else {
        await navigator.clipboard.writeText(html);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Copy failed:", err);
    }
  };

  return (
    <Tooltip title={copied ? "Copied!" : "Copy to clipboard"} placement="top">
      <IconButton
        onClick={handleCopy}
        size="small"
        sx={{
          color: copied ? "#10b981" : "#94a3b8",
          border: "1px solid",
          borderColor: copied ? "#10b981" : "#334155",
          borderRadius: 1,
          p: 0.6,
          "&:hover": { borderColor: "#3b82f6", color: "#3b82f6" },
        }}
      >
        {copied
          ? <CheckIcon sx={{ fontSize: 16 }} />
          : <ContentCopyIcon sx={{ fontSize: 16 }} />
        }
      </IconButton>
    </Tooltip>
  );
};

// ── Newsletter preview — Cloudsfer & Tzunami email-style template ─────────────
const RenderedNewsletter = ({
  newsletter,
  isEditing = false,
  editedContent = null,
  onContentChange = null,
  onSave = null,
  onCancel = null,
  isSaving = false,
}) => {
  const c = isEditing && editedContent ? editedContent : (newsletter?.content || {});

  // Extract full continuous text
  const getFullText = () => {
    if (c.full_text != null && c.full_text !== "") return stripHtml(c.full_text);
    const parts = [
      stripHtml(c.hook_paragraph),
      stripHtml(c.stat_paragraph),
      stripHtml(c.context_paragraph),
      stripHtml(c.solution_paragraph),
    ].filter(Boolean);
    if (parts.length > 0) return parts.join("\n\n");
    const fallback = stripHtml(c.answer || c.analyst_note || c.description || "");
    return fallback || "The latest developments and strategic insights in data security, cloud resilience, and governance.";
  };

  const fullText = getFullText();
  const highlight = stripHtml(c.highlight_stat || "");

  const rawHeadline = stripHtml(c.email_subject_line || c.headline || newsletter?.title || "Industry Watch Digest");
  const headline = rawHeadline.replace(/\s*—\s*\d{4}-\d{2}-\d{2}.*$/, "").trim() || rawHeadline;

  // Highlight stat within text
  const renderStatWithHighlight = (text, stat) => {
    const cleanText = stripHtml(text);
    const cleanStat = stripHtml(stat);
    if (!cleanStat) return cleanText;
    const parts = cleanText.split(new RegExp(`(${cleanStat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i'));
    return parts.map((p, i) =>
      p.toLowerCase() === cleanStat.toLowerCase()
        ? <Box key={i} component="span" sx={{ color: "#7FA9E8", fontWeight: "bold" }}>{p}</Box>
        : p
    );
  };

  const handleHeadlineChange = (e) => {
    const val = e.target.value;
    if (onContentChange) {
      onContentChange({
        ...c,
        headline: val,
        email_subject_line: val,
      });
    }
  };

  const handleTextChange = (e) => {
    const newText = e.target.value;
    if (onContentChange) {
      const paras = newText.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      onContentChange({
        ...c,
        full_text: newText,
        hook_paragraph: paras[0] || "",
        stat_paragraph: paras[1] || "",
        context_paragraph: paras[2] || "",
        solution_paragraph: paras[3] || (paras.slice(3).join("\n\n")),
      });
    }
  };

  const paragraphs = fullText.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

  return (
    <Box sx={{
      bgcolor: "#FAFAFA",
      p: 0,
      borderRadius: 2,
      border: "1px solid #e2e8f0",
      maxWidth: 600,
      mx: "auto",
      position: "relative",
      overflow: "hidden",
      boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
    }}>
      {/* Live Editing Header Controls */}
      {isEditing && (
        <Box sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          bgcolor: "#eff6ff",
          borderBottom: "1px solid #bfdbfe",
          p: 1.5,
          flexWrap: "wrap",
          gap: 1,
        }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <EditIcon sx={{ color: "#2563eb", fontSize: 18 }} />
            <Typography sx={{ color: "#1e40af", fontWeight: 700, fontSize: "0.82rem" }}>
              Live Edit Mode — Edit headline and newsletter copy directly below
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Button
              size="small"
              onClick={onCancel}
              sx={{ color: "#64748b", textTransform: "none", fontSize: "0.75rem", py: 0.3 }}
            >
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={onSave}
              disabled={isSaving}
              startIcon={isSaving ? <CircularProgress size={12} color="inherit" /> : <SaveIcon sx={{ fontSize: 14 }} />}
              sx={{ bgcolor: "#2563eb", textTransform: "none", fontSize: "0.75rem", py: 0.3, px: 1.5, "&:hover": { bgcolor: "#1d4ed8" } }}
            >
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
          </Box>
        </Box>
      )}

      {/* Preheader with Cloudsfer Logo */}
      <Box sx={{ bgcolor: "#FAFAFA", py: 1.5, px: 2, textAlign: "center" }}>
        <Box
          component="a"
          href="https://www.cloudsfer.com/?utm_source=mailchimp&utm_medium=email&utm_campaign=cloudsfer-brief&utm_content=logo"
          target="_blank"
          rel="noopener noreferrer"
          sx={{ display: "inline-block" }}
        >
          <Box
            component="img"
            src={CLOUDSFER_LOGO_URL}
            alt="Cloudsfer"
            sx={{ maxWidth: "100%", width: 564, height: "auto", display: "inline-block", verticalAlign: "bottom" }}
          />
        </Box>
      </Box>

      {/* Header Banner Image */}
      <Box sx={{ bgcolor: "#FFFFFF", pt: 1, px: 0, textAlign: "center" }}>
        <Box
          component="img"
          src={HEADER_BANNER_URL}
          alt="Industry Watch"
          sx={{ width: "100%", maxWidth: 600, height: "auto", display: "block", mx: "auto" }}
        />
      </Box>

      {/* Body: Dark Navy Feature Block */}
      <Box sx={{ bgcolor: "#FFFFFF", py: 1, px: { xs: 1.5, sm: 2.25 } }}>
        <Box sx={{
          bgcolor: "#002551",
          borderRadius: 1,
          p: { xs: 2, sm: 2.5 },
          color: "#F2F2F2",
          textAlign: "left",
        }}>
          {/* Static Category Badge */}
          <Box sx={{
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: "12px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.8px",
            color: "#7FA9E8",
            mb: 1.25,
          }}>
            INDUSTRY WATCH
          </Box>

          {/* Headline ($H_1$) */}
          {isEditing ? (
            <Box sx={{ mb: 2 }}>
              <Typography variant="caption" sx={{ color: "#93c5fd", fontWeight: 600, mb: 0.5, display: "block" }}>
                Headline / Title:
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={headline}
                onChange={handleHeadlineChange}
                placeholder="Enter headline..."
                sx={{
                  "& .MuiOutlinedInput-root": {
                    bgcolor: "#001b3d",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    fontSize: "1.05rem",
                    "& fieldset": { borderColor: "#3b82f6" },
                    "&:hover fieldset": { borderColor: "#60a5fa" },
                  },
                }}
              />
            </Box>
          ) : (
            <Typography sx={{
              fontFamily: "Arial, Helvetica, sans-serif",
              fontSize: { xs: "1.25rem", sm: "1.5rem" },
              lineHeight: 1.25,
              fontWeight: 700,
              color: "#FFFFFF",
              letterSpacing: "-0.5px",
              mb: 1.75,
              textAlign: "left",
            }}>
              {headline}
            </Typography>
          )}

          {/* Body Paragraphs */}
          {isEditing ? (
            <Box sx={{ mb: 1 }}>
              <Typography variant="caption" sx={{ color: "#93c5fd", fontWeight: 600, mb: 0.5, display: "block" }}>
                Body Copy:
              </Typography>
              <TextareaAutosize
                minRows={10}
                value={fullText}
                onChange={handleTextChange}
                placeholder="Write or edit the newsletter body copy..."
                style={{
                  width: "100%",
                  fontFamily: "Helvetica, Arial, sans-serif",
                  fontSize: "0.9rem",
                  lineHeight: "1.6",
                  color: "#F2F2F2",
                  backgroundColor: "#001b3d",
                  border: "1.5px solid #3b82f6",
                  borderRadius: "6px",
                  padding: "12px 14px",
                  outline: "none",
                  boxSizing: "border-box",
                  resize: "vertical",
                  boxShadow: "0 0 0 3px rgba(59, 130, 246, 0.15)",
                }}
              />
            </Box>
          ) : (
            <Box>
              {paragraphs.map((para, idx) => (
                <Typography
                  key={idx}
                  sx={{
                    fontFamily: "Helvetica, Arial, sans-serif",
                    color: "#F2F2F2",
                    fontSize: "0.88rem",
                    lineHeight: 1.6,
                    mb: 1.5,
                    whiteSpace: "pre-wrap",
                    textAlign: "left",
                  }}
                >
                  {renderStatWithHighlight(para, highlight)}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      </Box>

      {/* Middle Diagram Graphic */}
      <Box sx={{ bgcolor: "#FFFFFF", px: { xs: 1.5, sm: 2.25 }, pb: 1.5, textAlign: "center" }}>
        <Box
          component="img"
          src={DIAGRAM_IMAGE_URL}
          alt="Cloudsfer Backup Workflow"
          sx={{ width: "100%", maxWidth: 564, height: "auto", display: "inline-block", verticalAlign: "bottom" }}
        />
      </Box>

      {/* Footer Area */}
      <Box sx={{ bgcolor: "#FAFAFA", pt: 1, pb: 2 }}>
        {/* Discovery CTA Button */}
        <Box sx={{ px: { xs: 2, sm: 2.5 }, mb: 2 }}>
          <Box
            component="a"
            href={CTA_URL}
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              display: "block",
              width: "100%",
              bgcolor: "#002551",
              color: "#FFFFFF",
              py: 1.75,
              borderRadius: "4px",
              fontWeight: 700,
              fontSize: "0.95rem",
              textDecoration: "none",
              textAlign: "center",
              boxSizing: "border-box",
              transition: "background-color 0.2s ease",
              "&:hover": { bgcolor: "#001b3d" },
            }}
          >
            {CTA_LABEL}
          </Box>
        </Box>

        {/* Ask AI About Cloudsfer Section */}
        <Box sx={{ px: 2, py: 1, textAlign: "center" }}>
          <Typography sx={{
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: "12px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.8px",
            color: "#002551",
            mb: 1.5,
          }}>
            Ask AI about Cloudsfer
          </Typography>
          <Box sx={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 1 }}>
            <Box
              component="a"
              href="https://chatgpt.com/?q=How%20does%20Cloudsfer%20protect%20business%20data%3F"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                px: 2, py: 0.75,
                bgcolor: "#FFFFFF",
                border: "1px solid #D6E4F5",
                borderRadius: "999px",
                color: "#002551",
                fontWeight: 700,
                fontSize: "13px",
                textDecoration: "none",
                "&:hover": { bgcolor: "#f1f5f9" },
              }}
            >
              <Box component="img" src={CHATGPT_ICON_URL} sx={{ width: 18, height: 18, mr: 1 }} />
              ChatGPT
            </Box>
            <Box
              component="a"
              href="https://www.google.com/search?udm=50&q=How%20does%20Cloudsfer%20protect%20business%20data%3F"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                px: 2, py: 0.75,
                bgcolor: "#FFFFFF",
                border: "1px solid #D6E4F5",
                borderRadius: "999px",
                color: "#002551",
                fontWeight: 700,
                fontSize: "13px",
                textDecoration: "none",
                "&:hover": { bgcolor: "#f1f5f9" },
              }}
            >
              <Box component="img" src={GEMINI_ICON_URL} sx={{ width: 18, height: 18, mr: 1 }} />
              Gemini
            </Box>
            <Box
              component="a"
              href="https://claude.ai/new?q=How%20does%20Cloudsfer%20protect%20business%20data%3F"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                px: 2, py: 0.75,
                bgcolor: "#FFFFFF",
                border: "1px solid #D6E4F5",
                borderRadius: "999px",
                color: "#002551",
                fontWeight: 700,
                fontSize: "13px",
                textDecoration: "none",
                "&:hover": { bgcolor: "#f1f5f9" },
              }}
            >
              <Box component="img" src={CLAUDE_ICON_URL} sx={{ width: 18, height: 18, mr: 1 }} />
              Claude
            </Box>
          </Box>
        </Box>

        {/* Divider */}
        <Box sx={{ borderTop: "2px solid #EEEEEE", mx: 2, my: 2 }} />

        {/* Compliance Footer */}
        <Box sx={{ px: 2, textAlign: "center", color: "#656565", fontSize: "12px", lineHeight: 1.5 }}>
          <Typography variant="caption" sx={{ display: "block", color: "#656565", fontStyle: "italic", mb: 0.75 }}>
            {FOOTER_COPYRIGHT}
          </Typography>
          <Typography variant="caption" sx={{ display: "block", color: "#656565" }}>
            <strong>Our mailing address is:</strong><br />
            {FOOTER_ADDRESS}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};




// ── Mailchimp Campaign Modal ──────────────────────────────────────────────────


// ── Audience Management Modal (Manage Audience Name : ID mappings) ────────────
const AudienceManagementModal = ({ open, onClose, onAudiencesUpdated, onInspectAudience, C }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [audiences, setAudiences] = useState([]);
  const [nameInput, setNameInput] = useState("");
  const [idInput, setIdInput] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAudiences = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const raw = await getPref("mailchimp_custom_audiences", "[]");
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        setAudiences(list);
      }
    } catch (err) {
      console.error("Failed to load custom audiences:", err);
      setError("Failed to load saved audiences.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadAudiences();
      setError("");
      setSuccess("");
    }
  }, [open, loadAudiences]);

  const handleAddAudience = async () => {
    setError("");
    setSuccess("");
    const name = nameInput.trim();
    const id = idInput.trim();
    if (!name) {
      setError("Please enter an Audience Name (e.g. Audience1).");
      return;
    }
    if (!id) {
      setError("Please enter a valid Mailchimp Audience ID.");
      return;
    }
    if (audiences.some((a) => a.id.toLowerCase() === id.toLowerCase())) {
      setError(`Audience ID "${id}" is already in your list.`);
      return;
    }

    const updated = [...audiences, { id, name }];
    setSaving(true);
    try {
      await setPref("mailchimp_custom_audiences", JSON.stringify(updated));
      setAudiences(updated);
      setNameInput("");
      setIdInput("");
      setSuccess(`Audience "${name}" added successfully!`);
      if (onAudiencesUpdated) onAudiencesUpdated(updated);
    } catch (err) {
      setError(err.message || "Failed to save audience.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAudience = async (idToDelete) => {
    const updated = audiences.filter((a) => a.id !== idToDelete);
    setSaving(true);
    try {
      await setPref("mailchimp_custom_audiences", JSON.stringify(updated));
      setAudiences(updated);
      setSuccess("Audience removed.");
      if (onAudiencesUpdated) onAudiencesUpdated(updated);
    } catch (err) {
      setError(err.message || "Failed to update audience list.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ bgcolor: C.card, color: C.text, borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <PeopleIcon sx={{ color: "#3b82f6" }} />
          <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1.05rem" }}>
            Manage Mailchimp Audiences
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose} sx={{ color: C.textMuted }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ bgcolor: C.card, pt: 2.5 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

        <Typography variant="body2" sx={{ color: C.textMuted, fontSize: "0.82rem", mb: 2 }}>
          Add your target audience names and their Mailchimp IDs (e.g. <code>Audience1 : d71a823b12</code>). These are saved in your database and appear as checkmarked options during campaign dispatch.
        </Typography>

        {/* Add New Audience Form */}
        <Box sx={{ p: 2, bgcolor: C.cardInner, borderRadius: 2, border: `1px solid ${C.border}`, mb: 3 }}>
          <Typography variant="subtitle2" sx={{ color: C.text, fontWeight: 700, mb: 1.5, fontSize: "0.85rem" }}>
            Add New Audience
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5, mb: 1.5 }}>
            <TextField
              size="small"
              label="Audience Name"
              placeholder="e.g. Audience1 or VIP Clients"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <TextField
              size="small"
              label="Audience / List ID"
              placeholder="e.g. d71a823b12"
              value={idInput}
              onChange={(e) => setIdInput(e.target.value)}
            />
          </Box>
          <Button
            variant="contained"
            size="small"
            onClick={handleAddAudience}
            disabled={saving}
            startIcon={<AddIcon />}
            sx={{ bgcolor: "#3b82f6", textTransform: "none", fontWeight: 600, fontSize: "0.8rem" }}
          >
            Add Audience
          </Button>
        </Box>

        {/* Saved Audiences List */}
        <Typography variant="subtitle2" sx={{ color: C.text, fontWeight: 700, mb: 1.5, fontSize: "0.85rem" }}>
          Configured Audiences ({audiences.length})
        </Typography>

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress size={24} sx={{ color: "#3b82f6" }} />
          </Box>
        ) : audiences.length === 0 ? (
          <Box sx={{ p: 3, textAlign: "center", bgcolor: C.cardInner, borderRadius: 1.5, border: `1px dashed ${C.border}` }}>
            <Typography variant="caption" sx={{ color: C.textMuted }}>
              No custom audiences configured yet. Add your first audience above.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1} sx={{ maxHeight: 220, overflowY: "auto", pr: 0.5 }}>
            {audiences.map((aud) => (
              <Box
                key={aud.id}
                sx={{
                  p: 1.5,
                  bgcolor: C.cardInner,
                  borderRadius: 1.5,
                  border: `1px solid ${C.border}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Box>
                  <Typography variant="body2" sx={{ color: C.text, fontWeight: 600, fontSize: "0.85rem" }}>
                    {aud.name}
                  </Typography>
                  <Typography variant="caption" sx={{ color: C.textMuted, fontSize: "0.75rem", fontFamily: "monospace" }}>
                    ID: {aud.id}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <Tooltip title="View Contacts / Members">
                    <IconButton
                      size="small"
                      onClick={() => onInspectAudience && onInspectAudience(aud)}
                      sx={{ color: C.textMuted, "&:hover": { color: "#3b82f6" } }}
                    >
                      <VisibilityIcon sx={{ fontSize: 17 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete Audience">
                    <IconButton
                      size="small"
                      onClick={() => handleDeleteAudience(aud.id)}
                      disabled={saving}
                      sx={{ color: C.textMuted, "&:hover": { color: "#ef4444" } }}
                    >
                      <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            ))}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ bgcolor: C.card, px: 3, py: 2, borderTop: `1px solid ${C.border}` }}>
        <Button onClick={onClose} variant="outlined" sx={{ color: C.text, borderColor: C.border, textTransform: "none" }}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
};


// ── Audience Members / Contacts Inspector Modal ──────────────────────────────
const AudienceMembersModal = ({ open, onClose, audience, C }) => {
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [error, setError] = useState("");
  const [copiedEmail, setCopiedEmail] = useState("");

  const loadMembers = useCallback(async () => {
    if (!audience?.id) return;
    setLoading(true);
    setError("");
    try {
      const url = `${API_BASE}/api/mailchimp/audiences/${audience.id}/members?count=100${
        statusFilter !== "all" ? `&status=${statusFilter}` : ""
      }`;
      const res = await apiFetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to load audience contacts.");
      }
      const data = await res.json();
      setMembers(data.members || []);
      setTotalItems(data.total_items || (data.members || []).length);
    } catch (err) {
      setError(err.message || "Failed to load audience contacts.");
    } finally {
      setLoading(false);
    }
  }, [audience?.id, statusFilter]);

  useEffect(() => {
    if (open && audience?.id) {
      loadMembers();
    }
  }, [open, audience?.id, loadMembers]);

  const handleCopy = (email) => {
    navigator.clipboard.writeText(email);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(""), 2000);
  };

  const filteredMembers = members.filter((m) => {
    const q = search.toLowerCase();
    const email = (m.email_address || "").toLowerCase();
    const name = (m.full_name || "").toLowerCase();
    const tags = (m.tags || []).join(" ").toLowerCase();
    return email.includes(q) || name.includes(q) || tags.includes(q);
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle
        sx={{
          bgcolor: C.card,
          color: C.text,
          borderBottom: `1px solid ${C.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          py: 2,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <PeopleIcon sx={{ color: "#3b82f6" }} />
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, fontSize: "1.05rem" }}>
              {audience?.name || "Audience Contacts"}
            </Typography>
            <Typography variant="caption" sx={{ color: C.textMuted, fontFamily: "monospace" }}>
              ID: {audience?.id} • Total Contacts: {totalItems}
            </Typography>
          </Box>
        </Box>
        <IconButton size="small" onClick={onClose} sx={{ color: C.textMuted }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ bgcolor: C.card, pt: 2.5, minHeight: 360 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* Search & Filter Controls */}
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, mb: 2.5, alignItems: "center", justifyContent: "space-between" }}>
          <TextField
            size="small"
            placeholder="Search email, name or tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 260, flex: 1 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: C.textMuted, fontSize: 18 }} />
                </InputAdornment>
              ),
            }}
          />

          <Stack direction="row" spacing={0.8}>
            {["all", "subscribed", "unsubscribed", "cleaned"].map((st) => (
              <Chip
                key={st}
                label={st.charAt(0).toUpperCase() + st.slice(1)}
                size="small"
                clickable
                onClick={() => setStatusFilter(st)}
                sx={{
                  fontWeight: 600,
                  fontSize: "0.75rem",
                  bgcolor: statusFilter === st ? "#3b82f6" : C.cardInner,
                  color: statusFilter === st ? "#fff" : C.textMuted,
                  border: `1px solid ${statusFilter === st ? "#3b82f6" : C.border}`,
                  "&:hover": {
                    bgcolor: statusFilter === st ? "#2563eb" : C.card,
                  },
                }}
              />
            ))}
          </Stack>
        </Box>

        {loading ? (
          <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", py: 8, gap: 1.5 }}>
            <CircularProgress size={32} sx={{ color: "#3b82f6" }} />
            <Typography variant="body2" sx={{ color: C.textMuted }}>
              Loading subscriber contacts from Mailchimp...
            </Typography>
          </Box>
        ) : filteredMembers.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center", bgcolor: C.cardInner, borderRadius: 2, border: `1px dashed ${C.border}` }}>
            <PeopleIcon sx={{ fontSize: 36, color: C.textMuted, mb: 1, opacity: 0.6 }} />
            <Typography variant="body2" sx={{ color: C.text, fontWeight: 600, mb: 0.5 }}>
              No contacts found
            </Typography>
            <Typography variant="caption" sx={{ color: C.textMuted }}>
              {search ? "No subscribers match your search filter." : "This audience list currently has no contacts."}
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1} sx={{ maxHeight: 380, overflowY: "auto", pr: 0.5 }}>
            {filteredMembers.map((m) => {
              const isSubscribed = m.status === "subscribed";
              const isUnsub = m.status === "unsubscribed";
              return (
                <Box
                  key={m.id || m.email_address}
                  sx={{
                    p: 1.5,
                    bgcolor: C.cardInner,
                    borderRadius: 1.5,
                    border: `1px solid ${C.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 1.5,
                  }}
                >
                  <Box sx={{ minWidth: 220, flex: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography variant="body2" sx={{ color: C.text, fontWeight: 700, fontSize: "0.85rem" }}>
                        {m.email_address}
                      </Typography>
                      <Tooltip title={copiedEmail === m.email_address ? "Copied!" : "Copy Email"}>
                        <IconButton
                          size="small"
                          onClick={() => handleCopy(m.email_address)}
                          sx={{ p: 0.2, color: copiedEmail === m.email_address ? "#22c55e" : C.textMuted }}
                        >
                          {copiedEmail === m.email_address ? <CheckIcon sx={{ fontSize: 13 }} /> : <ContentCopyIcon sx={{ fontSize: 13 }} />}
                        </IconButton>
                      </Tooltip>
                    </Box>
                    <Typography variant="caption" sx={{ color: C.textMuted, fontSize: "0.75rem" }}>
                      {m.full_name ? m.full_name : "No name provided"}
                      {m.opt_in_time ? ` • Joined ${new Date(m.opt_in_time).toLocaleDateString()}` : ""}
                    </Typography>
                  </Box>

                  {/* Tags */}
                  {Array.isArray(m.tags) && m.tags.length > 0 && (
                    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", maxWidth: 200 }}>
                      {m.tags.slice(0, 3).map((tag) => (
                        <Chip key={tag} label={tag} size="small" sx={{ fontSize: "0.68rem", height: 20, bgcolor: C.card, color: C.textMuted, border: `1px solid ${C.border}` }} />
                      ))}
                      {m.tags.length > 3 && (
                        <Chip label={`+${m.tags.length - 3}`} size="small" sx={{ fontSize: "0.68rem", height: 20, bgcolor: C.card, color: C.textMuted }} />
                      )}
                    </Box>
                  )}

                  {/* Status Badge */}
                  <Chip
                    label={m.status || "Unknown"}
                    size="small"
                    sx={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      bgcolor: isSubscribed ? "rgba(34, 197, 94, 0.12)" : isUnsub ? "rgba(239, 68, 68, 0.12)" : C.card,
                      color: isSubscribed ? "#22c55e" : isUnsub ? "#ef4444" : C.textMuted,
                      border: `1px solid ${isSubscribed ? "rgba(34, 197, 94, 0.3)" : isUnsub ? "rgba(239, 68, 68, 0.3)" : C.border}`,
                    }}
                  />
                </Box>
              );
            })}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ bgcolor: C.card, px: 3, py: 1.5, borderTop: `1px solid ${C.border}` }}>
        <Button onClick={onClose} variant="outlined" sx={{ color: C.text, borderColor: C.border, textTransform: "none" }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};


// ── Mailchimp Campaign Modal (Dedicated Send or Draft) ────────────────────────
const MailchimpCampaignModal = ({ open, onClose, newsletter, mode = "send", onCampaignSent, C }) => {
  const isDraftMode = mode === "draft";
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [config, setConfig] = useState(null);
  const [audiences, setAudiences] = useState([]);
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [selectedAudienceIds, setSelectedAudienceIds] = useState([]);
  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [error, setError] = useState("");

  const lastInitIdRef = React.useRef(null);

  useEffect(() => {
    if (!open) {
      lastInitIdRef.current = null;
      return;
    }
    // Only initialize once per open session or newsletter ID/mode change
    if (lastInitIdRef.current === `${newsletter?.id}-${mode}`) {
      return;
    }
    lastInitIdRef.current = `${newsletter?.id}-${mode}`;

    setError("");
    setSubject(newsletter?.title || "TrendSense Newsletter");
    const c = newsletter?.content || {};
    const hook = c.full_text ? c.full_text.slice(0, 120) : (c.hook_paragraph || "").slice(0, 120);
    setPreviewText(hook);

    const loadData = async () => {
      setLoading(true);
      try {
        const [cfgRes, audRes, dbAudRaw] = await Promise.all([
          apiFetch(`${API_BASE}/api/mailchimp/config`),
          apiFetch(`${API_BASE}/api/mailchimp/audiences`),
          getPref("mailchimp_custom_audiences", "[]"),
        ]);

        const audMap = new Map();

        // 1. Load from DB UserPreferences
        try {
          const customList = JSON.parse(dbAudRaw);
          if (Array.isArray(customList)) {
            customList.forEach((a) => {
              if (a && a.id) audMap.set(String(a.id), { id: String(a.id), name: a.name || a.id });
            });
          }
        } catch {}

        // 2. Load from API config
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setConfig(cfg);
          setFromName(cfg.default_from_name || "TrendSense Newsletter");
          setFromEmail(cfg.default_from_email || "");
          if (Array.isArray(cfg.custom_audiences)) {
            cfg.custom_audiences.forEach((a) => {
              if (a && a.id) audMap.set(String(a.id), { id: String(a.id), name: a.name || a.id });
            });
          }
        }

        // 3. Load from Mailchimp live audiences
        if (audRes.ok) {
          const audData = await audRes.json();
          const list = audData.audiences || [];
          list.forEach((a) => {
            if (a && a.id) audMap.set(String(a.id), { ...a, id: String(a.id), name: a.name || a.id });
          });
        }

        const merged = Array.from(audMap.values());
        setAudiences(merged);
        if (merged.length > 0) {
          setSelectedAudienceIds((prev) => (prev && prev.length > 0 ? prev : [merged[0].id]));
        }
      } catch (err) {
        console.error("Failed to load Mailchimp data:", err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [open, newsletter?.id, mode]);

  const handleAction = async () => {
    setError("");
    if (!subject.trim()) {
      setError("Please enter a campaign subject line.");
      return;
    }
    if (!selectedAudienceIds || selectedAudienceIds.length === 0) {
      setError("Please select at least one Target Audience list.");
      return;
    }
    if (!fromEmail.trim()) {
      setError("Please enter a verified Sender Email.");
      return;
    }

    setSending(true);
    try {
      const endpoint = isDraftMode
        ? `${API_BASE}/api/newsletters/${newsletter.id}/mailchimp/draft`
        : `${API_BASE}/api/newsletters/${newsletter.id}/mailchimp/send`;

      const payload = {
        subject,
        preview_text: previewText,
        audience_ids: selectedAudienceIds,
        audience_id: selectedAudienceIds.join(","),
        from_name: fromName,
        from_email: fromEmail,
      };

      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || (isDraftMode ? "Failed to create draft." : "Campaign send failed."));
      }

      onCampaignSent(data);
      onClose();
    } catch (err) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ bgcolor: C.card, color: C.text, borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 1 }}>
        {isDraftMode ? (
          <>
            <DraftsIcon sx={{ color: "#f59e0b" }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
              Save as Draft in Mailchimp
            </Typography>
          </>
        ) : (
          <>
            <SendIcon sx={{ color: "#2baadf" }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
              Send via Mailchimp Immediately
            </Typography>
          </>
        )}
      </DialogTitle>

      <DialogContent sx={{ bgcolor: C.card, pt: 3 }}>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress sx={{ color: isDraftMode ? "#f59e0b" : "#2baadf" }} />
          </Box>
        ) : !config?.configured ? (
          <Box sx={{ py: 3, textAlign: "left" }}>
            <Alert severity="warning" sx={{ mb: 2 }}>
              <strong>Mailchimp is not configured yet!</strong>
              <br /><br />
              Add the following to your <code>.env</code> file:
              <pre style={{ margin: "8px 0 0 0", padding: "8px", background: "rgba(0,0,0,0.06)", borderRadius: "4px", fontSize: "0.8rem" }}>
                MAILCHIMP_API_KEY=your_key_here<br />
                MAILCHIMP_SERVER_PREFIX=us21<br />
                MAILCHIMP_FROM_EMAIL=your_email@example.com<br />
                MAILCHIMP_FROM_NAME=TrendSense Newsletter
              </pre>
            </Alert>
          </Box>
        ) : (
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}

            {/* Mode Note Banner */}
            {isDraftMode ? (
              <Box sx={{ p: 1.5, bgcolor: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.25)", borderRadius: 1.5 }}>
                <Typography variant="caption" sx={{ color: "#f59e0b", fontWeight: 600, display: "block" }}>
                  📁 Creates an editable campaign draft in your Mailchimp account for each selected audience without broadcasting.
                </Typography>
              </Box>
            ) : (
              <Box sx={{ p: 1.5, bgcolor: "rgba(59, 130, 246, 0.08)", border: "1px solid rgba(59, 130, 246, 0.25)", borderRadius: 1.5 }}>
                <Typography variant="caption" sx={{ color: "#3b82f6", fontWeight: 600, display: "block" }}>
                  🚀 Broadcasts this newsletter immediately to all active subscribers across each selected audience.
                </Typography>
              </Box>
            )}

            <TextField
              label="Campaign Subject Line"
              fullWidth
              size="small"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />

            <TextField
              label="Preview Snippet (Preheader)"
              fullWidth
              size="small"
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder="Short hook shown in subscriber inboxes..."
            />

            <FormControl fullWidth size="small">
              <InputLabel id="target-audience-label">Target Audience Lists (Check single or multiple)</InputLabel>
              <Select
                labelId="target-audience-label"
                multiple
                value={selectedAudienceIds}
                onChange={(e) => {
                  const val = typeof e.target.value === "string" ? e.target.value.split(",") : e.target.value;
                  setSelectedAudienceIds(val);
                }}
                input={<OutlinedInput label="Target Audience Lists (Check single or multiple)" />}
                renderValue={(selectedIds) => {
                  if (!selectedIds || selectedIds.length === 0) return <em>Select target audience(s)...</em>;
                  return (
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                      {selectedIds.map((id) => {
                        const match = audiences.find((a) => String(a.id) === String(id));
                        return (
                          <Chip
                            key={id}
                            label={match ? `${match.name} (${id})` : id}
                            size="small"
                            sx={{
                              height: 22,
                              fontSize: "0.72rem",
                              bgcolor: "rgba(59, 130, 246, 0.15)",
                              color: C.text,
                              borderColor: "#3b82f6",
                              border: "1px solid",
                            }}
                          />
                        );
                      })}
                    </Box>
                  );
                }}
              >
                {audiences.map((aud) => (
                  <MenuItem key={aud.id} value={aud.id}>
                    <Checkbox
                      checked={selectedAudienceIds.indexOf(aud.id) > -1}
                      size="small"
                      sx={{ p: 0.5, mr: 1, color: "#3b82f6", "&.Mui-checked": { color: "#3b82f6" } }}
                    />
                    <ListItemText
                      primary={aud.name}
                      secondary={`ID: ${aud.id}${aud.member_count !== undefined ? ` · ${aud.member_count} subscribers` : ""}`}
                      primaryTypographyProps={{ fontSize: "0.85rem", fontWeight: 600, color: C.text }}
                      secondaryTypographyProps={{ fontSize: "0.72rem", color: C.textMuted }}
                    />
                  </MenuItem>
                ))}
                {audiences.length === 0 && (
                  <MenuItem disabled value="">
                    <em>No audiences found. Please add an audience in Manage Audiences.</em>
                  </MenuItem>
                )}
              </Select>
            </FormControl>

            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
              <TextField
                label="From Name"
                size="small"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
              />
              <TextField
                label="From / Reply-To Email"
                size="small"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                required
              />
            </Box>
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ bgcolor: C.card, px: 3, py: 2, borderTop: `1px solid ${C.border}` }}>
        <Button onClick={onClose} sx={{ color: C.textMuted }}>
          Cancel
        </Button>
        {config?.configured && (
          <Button
            onClick={handleAction}
            variant="contained"
            disabled={sending || loading}
            startIcon={
              sending ? (
                <CircularProgress size={16} color="inherit" />
              ) : isDraftMode ? (
                <DraftsIcon />
              ) : (
                <SendIcon />
              )
            }
            sx={{
              bgcolor: isDraftMode ? "#f59e0b" : "#2baadf",
              color: isDraftMode ? "#000000" : "#ffffff",
              fontWeight: 700,
              textTransform: "none",
              "&:hover": {
                bgcolor: isDraftMode ? "#d97706" : "#2290be",
              },
            }}
          >
            {sending
              ? isDraftMode
                ? "Creating Draft(s)..."
                : "Broadcasting..."
              : isDraftMode
              ? `Save Draft${selectedAudienceIds.length > 1 ? ` (${selectedAudienceIds.length} lists)` : ""}`
              : `Send Campaign${selectedAudienceIds.length > 1 ? ` (${selectedAudienceIds.length} lists)` : ""}`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};



// ── Mailchimp Report Modal ────────────────────────────────────────────────────
const MailchimpReportModal = ({ open, onClose, newsletter, C }) => {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !newsletter) return;
    setLoading(true);
    setError("");
    apiFetch(`${API_BASE}/api/newsletters/${newsletter.id}/mailchimp/report`)
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setReport(data);
        } else {
          const err = await res.json();
          setError(err.detail || "Could not load report");
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [open, newsletter]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ bgcolor: C.card, color: C.text, borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 1 }}>
        <BarChartIcon sx={{ color: "#10b981" }} />
        <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1.1rem" }}>
          Campaign Engagement Analytics
        </Typography>
      </DialogTitle>
      <DialogContent sx={{ bgcolor: C.card, pt: 3 }}>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress sx={{ color: "#10b981" }} />
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ my: 2 }}>{error}</Alert>
        ) : report ? (
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            <Box sx={{ p: 2, bgcolor: C.cardInner, borderRadius: 1.5, border: `1px solid ${C.border}` }}>
              <Typography variant="caption" sx={{ color: C.textMuted }}>CAMPAIGN</Typography>
              <Typography variant="body1" sx={{ fontWeight: 700, color: C.text }}>{report.campaign_title || report.subject_line}</Typography>
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 1.5 }}>
              <Box sx={{ p: 1.5, bgcolor: C.cardInner, borderRadius: 1.5, border: `1px solid ${C.border}`, textAlign: "center" }}>
                <Typography variant="caption" sx={{ color: C.textMuted }}>Emails Sent</Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: C.text }}>{report.emails_sent}</Typography>
              </Box>
              <Box sx={{ p: 1.5, bgcolor: C.cardInner, borderRadius: 1.5, border: `1px solid ${C.border}`, textAlign: "center" }}>
                <Typography variant="caption" sx={{ color: C.textMuted }}>Open Rate</Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#10b981" }}>
                  {((report.opens?.open_rate || 0) * 100).toFixed(1)}%
                </Typography>
                <Typography variant="caption" sx={{ color: C.textMuted, fontSize: "0.65rem" }}>
                  {report.opens?.unique_opens || 0} unique opens
                </Typography>
              </Box>
              <Box sx={{ p: 1.5, bgcolor: C.cardInner, borderRadius: 1.5, border: `1px solid ${C.border}`, textAlign: "center" }}>
                <Typography variant="caption" sx={{ color: C.textMuted }}>Click Rate</Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#3b82f6" }}>
                  {((report.clicks?.click_rate || 0) * 100).toFixed(1)}%
                </Typography>
                <Typography variant="caption" sx={{ color: C.textMuted, fontSize: "0.65rem" }}>
                  {report.clicks?.unique_clicks || 0} clicks
                </Typography>
              </Box>
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", px: 1 }}>
              <Typography variant="caption" sx={{ color: C.textMuted }}>
                Unsubscribed: {report.unsubscribed || 0}
              </Typography>
              <Typography variant="caption" sx={{ color: C.textMuted }}>
                Bounces: {(report.bounces?.hard_bounces || 0) + (report.bounces?.soft_bounces || 0)}
              </Typography>
            </Box>
          </Stack>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ bgcolor: C.card, px: 3, py: 2, borderTop: `1px solid ${C.border}` }}>
        <Button onClick={onClose} variant="contained" sx={{ bgcolor: "#3b82f6" }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Sidebar newsletter entry with hover-reveal delete ────────────────────────

const SidebarNewsletterEntry = ({ nl, isSelected, onSelect, onDelete, formatDate,
  selectedItemBg, selectedItemBdr, C }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <Box
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      sx={{
        p: 2,
        bgcolor: isSelected ? selectedItemBg : C.cardInner,
        border: "1px solid",
        borderColor: isSelected ? selectedItemBdr : C.border,
        borderRadius: 1.5, cursor: "pointer",
        transition: "all 0.2s",
        "&:hover": { borderColor: "#3b82f6", bgcolor: C.hover },
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between",
        alignItems: "flex-start", gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ color: C.text, fontWeight: 600,
            fontSize: "0.8rem", overflow: "hidden", textOverflow: "ellipsis",
            whiteSpace: "nowrap" }}>
            {nl.title}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5 }}>
            <CalendarTodayIcon sx={{ fontSize: 11, color: C.textMuted }} />
            <Typography variant="caption" sx={{ color: C.textMuted, fontSize: "0.68rem" }}>
              {formatDate(nl.article_date)}
            </Typography>
          </Box>
        </Box>
        {hovered ? (
          <Tooltip title="Delete">
            <IconButton size="small"
              onClick={(e) => { e.stopPropagation(); onDelete(nl.id); }}
              sx={{ p: 0.2, color: C.textMuted, "&:hover": { color: "#ef4444" } }}>
              <DeleteOutlineIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
        ) : (
          <Chip
            label={`${nl.article_count} art.`}
            size="small"
            sx={{ bgcolor: C.hover, color: C.textSub,
              fontSize: "0.6rem", height: 18, flexShrink: 0 }}
          />
        )}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 1, minWidth: 0, overflow: "hidden" }}>
        <AutoAwesomeIcon sx={{ fontSize: 11, flexShrink: 0,
          color: PROVIDER_COLORS[nl.provider] || C.textMuted }} />
        <Typography variant="caption" sx={{
          color: PROVIDER_COLORS[nl.provider] || C.textMuted,
          fontSize: "0.65rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {nl.provider} · {nl.model}
        </Typography>
      </Box>
    </Box>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
const Newsletter = () => {
  const { C, isDark } = useAppTheme();
  const theme    = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [newsletters,  setNewsletters]  = useState([]);
  const [selected,     setSelected]     = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [dateFilter,   setDateFilter]   = useState("");
  const [sidebarOpen,  setSidebarOpen]  = useState(
    typeof window === "undefined" || window.innerWidth >= 960
  );

  const [searchParams] = useSearchParams();
  const idParam = searchParams.get("id");
  const shouldEdit = searchParams.get("edit") === "true";

  // Load sidebar state from DB on mount
  useEffect(() => {
    getPref("nl_sidebar_open", null).then((val) => {
      if (val !== null) setSidebarOpen(val !== "false");
    });
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      setPref("nl_sidebar_open", String(next));
      return next;
    });
  };

  const fetchNewsletters = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/newsletters`);
      if (res.ok) {
        const data = await res.json();
        const list = data.newsletters || [];
        setNewsletters(list);
        setSelected(prev => {
          if (idParam) {
            const targetId = parseInt(idParam, 10);
            const directMatch = list.find(n => n.id === targetId || String(n.id) === idParam || n.job_id === idParam);
            if (directMatch) return directMatch;
          }
          if (prev === null) return list.length > 0 ? list[0] : null;
          const updated = list.find(n => n.id === prev.id);
          return updated ?? prev;
        });
      }
    } catch (e) {
      console.error("Failed to fetch newsletters:", e);
    } finally {
      setLoading(false);
    }
  }, [idParam]);

  useEffect(() => {
    fetchNewsletters();
    const id = setInterval(() => fetchNewsletters(true), 30_000);
    return () => clearInterval(id);
  }, [fetchNewsletters]);

  const handleDelete = async (id) => {
    try {
      await apiFetch(`${API_BASE}/api/newsletters/${id}`, { method: "DELETE" });
    } catch {}
    setNewsletters(prev => prev.filter(n => n.id !== id));
    if (selected?.id === id) {
      const remaining = newsletters.filter(n => n.id !== id);
      setSelected(remaining.length > 0 ? remaining[0] : null);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
        weekday: "short", year: "numeric", month: "short", day: "numeric",
      });
    } catch { return dateStr; }
  };

  const [isLiveEditing,     setIsLiveEditing]     = useState(false);
  const [editedTitle,       setEditedTitle]       = useState("");
  const [editedContent,     setEditedContent]     = useState({});
  const [isSavingLive,      setIsSavingLive]      = useState(false);
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [campaignModalMode, setCampaignModalMode] = useState("send"); // "send" | "draft"
  const [reportModalOpen,   setReportModalOpen]   = useState(false);
  const [audienceModalOpen, setAudienceModalOpen] = useState(false);
  const [inspectAudience,   setInspectAudience]   = useState(null);
  const [snack,             setSnack]             = useState({ open: false, msg: "", severity: "success" });

  // ── "Generate Newsletters": same flow as the Teams scheduler, but the ──────
  // ── keywords come from the popup below (saved "newsletter" list), not from ──
  // ── the Scraping page ───────────────────────────────────────────────────────
  // genRunning tracks the run itself (scrape → Teams card) and is independent
  // of the popup, so closing the popup never affects the flow.
  const [genRunning, setGenRunning] = useState(false);
  // genPopup.stage: "started" | "sent" | "empty" | "error"
  const [genPopup, setGenPopup] = useState({ open: false, stage: "started", keywordCount: 0, articleCount: 0, error: "" });
  const genTaskPollRef = useRef(null); // polls /api/tasks/{id} until the scrape finishes
  const genNlPollRef   = useRef(null); // fast newsletter refresh while awaiting Teams approval
  const genNlStopRef   = useRef(null);

  const closeGenPopup = () => setGenPopup((prev) => ({ ...prev, open: false }));

  const stopGenPolling = useCallback(() => {
    if (genTaskPollRef.current) { clearInterval(genTaskPollRef.current); genTaskPollRef.current = null; }
    if (genNlPollRef.current)   { clearInterval(genNlPollRef.current);   genNlPollRef.current   = null; }
    if (genNlStopRef.current)   { clearTimeout(genNlStopRef.current);    genNlStopRef.current   = null; }
  }, []);

  useEffect(() => stopGenPolling, [stopGenPolling]);

  // Once the card is in Teams, refresh newsletters every 10s for up to 30 min
  // so approved newsletters appear without a manual reload.
  const startFastNewsletterRefresh = useCallback(() => {
    if (genNlPollRef.current) clearInterval(genNlPollRef.current);
    if (genNlStopRef.current) clearTimeout(genNlStopRef.current);
    genNlPollRef.current = setInterval(() => fetchNewsletters(true), 10_000);
    genNlStopRef.current = setTimeout(() => {
      clearInterval(genNlPollRef.current);
      genNlPollRef.current = null;
    }, 30 * 60_000);
  }, [fetchNewsletters]);

  // ── Keyword popup shown before a run: add / read / edit / delete keywords ──
  // Keywords live in the "newsletter" pool (scraper_keywords) so they persist.
  const KW_POOL = "newsletter";
  // "Articles per keyword" for this button only (the Teams scheduler is not
  // affected). Empty = the maximum. Remembered in user preferences.
  const LIMIT_PREF = "nl_generate_per_keyword_limit";
  const MAX_PER_KEYWORD = 25; // same cap as the backend (scrappa_google_news.MAX_PER_KEYWORD)
  const [kwDialog, setKwDialog] = useState({
    open: false, loading: false, busy: false, error: "",
    list: [], input: "", editingId: null, editValue: "", limit: "",
  });
  const patchKw = (patch) => setKwDialog((prev) => ({ ...prev, ...patch }));

  const loadNewsletterKeywords = useCallback(async () => {
    const res  = await apiFetch(`${API_BASE}/api/keywords`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || `Could not load keywords (${res.status})`);
    return data[KW_POOL] || [];
  }, []);

  const openKeywordDialog = async () => {
    if (genRunning) return;
    setKwDialog({ open: true, loading: true, busy: false, error: "", list: [], input: "", editingId: null, editValue: "", limit: "" });
    try {
      const [list, savedLimit] = await Promise.all([
        loadNewsletterKeywords(),
        getPref(LIMIT_PREF, ""),
      ]);
      // A limit saved before the 25 cap existed can be higher — bring it down.
      const limit = Number(savedLimit) > MAX_PER_KEYWORD ? MAX_PER_KEYWORD : savedLimit;
      patchKw({ list, limit: String(limit ?? ""), loading: false });
    } catch (e) {
      patchKw({ loading: false, error: e.message || "Could not load keywords." });
    }
  };

  const closeKeywordDialog = () => { if (!kwDialog.busy) patchKw({ open: false }); };

  // Splits "a, b,c" (or one per line) into trimmed, non-empty keywords.
  const parseKeywordInput = (text) =>
    text.split(/[,\n]/).map((k) => k.trim()).filter(Boolean);

  // "" → null (the maximum); a whole number 1–25 → that number; else → NaN (invalid).
  const parseLimit = (text) => {
    const t = String(text ?? "").trim();
    if (!t) return null;
    if (!/^\d+$/.test(t)) return NaN;
    const n = parseInt(t, 10);
    return n >= 1 && n <= MAX_PER_KEYWORD ? n : NaN;
  };
  const limitInvalid = Number.isNaN(parseLimit(kwDialog.limit));

  // Saves whatever is in the comma-separated box. Returns the refreshed list.
  const addKeywordsFromInput = async () => {
    const kws = parseKeywordInput(kwDialog.input);
    if (!kws.length) return kwDialog.list;
    patchKw({ busy: true, error: "" });
    try {
      const res  = await apiFetch(`${API_BASE}/api/keywords`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords: kws, pool: KW_POOL }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Could not add keywords (${res.status})`);
      const list = await loadNewsletterKeywords();
      patchKw({ list, input: "", busy: false });
      return list;
    } catch (e) {
      patchKw({ busy: false, error: e.message || "Could not add keywords." });
      return null;
    }
  };

  // Enter saves, and the field's blur that follows would save again: guard it.
  const kwEditSavingRef = useRef(false);
  // Esc cancels; the blur some browsers fire as the field unmounts must not save.
  const kwEditCancelledRef = useRef(false);
  const startKeywordEdit = (k) => {
    kwEditCancelledRef.current = false;
    patchKw({ editingId: k.id, editValue: k.keyword });
  };
  const cancelKeywordEdit = () => {
    kwEditCancelledRef.current = true;
    patchKw({ editingId: null, editValue: "" });
  };
  const saveKeywordEdit = async () => {
    if (kwEditSavingRef.current || kwEditCancelledRef.current) return;
    const { editingId, editValue, list } = kwDialog;
    const value = editValue.trim();
    const original = list.find((k) => k.id === editingId);
    if (!original || !value || value === original.keyword) {
      patchKw({ editingId: null, editValue: "" });
      return;
    }
    kwEditSavingRef.current = true;
    patchKw({ busy: true, error: "" });
    try {
      const res  = await apiFetch(`${API_BASE}/api/keywords/${editingId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Could not update keyword (${res.status})`);
      setKwDialog((prev) => ({
        ...prev, busy: false, editingId: null, editValue: "",
        list: prev.list.map((k) => (k.id === editingId ? { ...k, keyword: data.keyword } : k)),
      }));
    } catch (e) {
      patchKw({ busy: false, error: e.message || "Could not update keyword." });
    } finally {
      kwEditSavingRef.current = false;
    }
  };

  const deleteKeyword = async (id) => {
    patchKw({ busy: true, error: "" });
    try {
      const res = await apiFetch(`${API_BASE}/api/keywords/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || `Could not delete keyword (${res.status})`);
      }
      setKwDialog((prev) => ({
        ...prev, busy: false,
        list: prev.list.filter((k) => k.id !== id),
        ...(prev.editingId === id ? { editingId: null, editValue: "" } : {}),
      }));
    } catch (e) {
      patchKw({ busy: false, error: e.message || "Could not delete keyword." });
    }
  };

  // "Generate" in the popup: save any typed-but-unadded keywords, then run.
  const confirmGenerate = async () => {
    const list = await addKeywordsFromInput();
    if (!list) return;            // add failed; error is shown in the popup
    if (!list.length) {
      patchKw({ error: "Add at least one keyword first." });
      return;
    }
    const limit = parseLimit(kwDialog.limit);
    if (Number.isNaN(limit)) {
      patchKw({ error: `Articles per keyword must be a whole number from 1 to ${MAX_PER_KEYWORD}, or empty for ${MAX_PER_KEYWORD}.` });
      return;
    }
    setPref(LIMIT_PREF, limit == null ? "" : String(limit)); // remember for next time
    patchKw({ open: false });
    startNewsletterGeneration(limit);
  };

  const startNewsletterGeneration = async (perKeywordLimit = null) => {
    if (genRunning) return;
    setGenRunning(true);
    try {
      const res  = await apiFetch(`${API_BASE}/api/newsletter/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ per_keyword_limit: perKeywordLimit }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`);

      setGenPopup({
        open: true, stage: "started", keywordCount: data.keyword_count || 0,
        perKeywordLimit: data.per_keyword_limit ?? null, articleCount: 0, error: "",
      });

      const taskId    = data.task_id;
      const startedAt = Date.now();
      if (genTaskPollRef.current) clearInterval(genTaskPollRef.current);
      genTaskPollRef.current = setInterval(async () => {
        try {
          const tRes = await apiFetch(`${API_BASE}/api/tasks/${taskId}`);
          if (!tRes.ok) return;
          const task = await tRes.json();
          if (task.status === "running" && Date.now() - startedAt < 15 * 60_000) return;

          clearInterval(genTaskPollRef.current);
          genTaskPollRef.current = null;
          setGenRunning(false);

          const result = task.result || {};
          const count  = result.total_articles || 0;
          if (task.status === "completed" && count > 0 && result.teams_sent && !result.webhook_error) {
            setGenPopup((prev) => ({ ...prev, open: true, stage: "sent", articleCount: count, cardParts: result.card_parts || 1 }));
            startFastNewsletterRefresh();
          } else if (task.status === "completed" && count === 0) {
            setGenPopup((prev) => ({ ...prev, open: true, stage: "empty", articleCount: 0 }));
          } else {
            const err = task.error || result.webhook_error
              || (task.status === "running" ? "Timed out waiting for article collection." : "")
              || "Articles were collected but could not be sent to Teams. Check WEBHOOK_URL.";
            setGenPopup((prev) => ({ ...prev, open: true, stage: "error", articleCount: count, error: err }));
          }
          fetchNewsletters(true);
        } catch (e) {
          console.error("Generate newsletters: task poll failed", e);
        }
      }, 3000);
    } catch (e) {
      setGenRunning(false);
      setGenPopup({ open: true, stage: "error", keywordCount: 0, articleCount: 0, error: e.message || "Could not start article collection." });
    }
  };

  // Deep-link from Teams Adaptive Card (e.g. /newsletter?id=123&edit=true)
  const initialDeepLinkHandled = useRef(false);
  useEffect(() => {
    if (!idParam || initialDeepLinkHandled.current) return;
    const targetId = parseInt(idParam, 10);
    if (!targetId || isNaN(targetId)) return;

    const applySelection = (nl) => {
      initialDeepLinkHandled.current = true;
      setSelected(nl);
      setEditedTitle(nl.title || "");
      setEditedContent(nl.content || {});
      if (shouldEdit) {
        if (nl.mailchimp_status === "sent") {
          setIsLiveEditing(false);
          setSnack({
            open: true,
            msg: "This newsletter has already been broadcasted via Mailchimp and is locked in read-only mode to preserve campaign records.",
            severity: "warning",
          });
        } else {
          setIsLiveEditing(true);
        }
      }
    };

    // 1. Try finding in already fetched list
    if (newsletters.length > 0) {
      const found = newsletters.find(
        (n) => n.id === targetId || String(n.id) === idParam || n.job_id === idParam
      );
      if (found) {
        applySelection(found);
        return;
      }
    }

    // 2. Direct fallback API fetch if not found in list or list still loading
    apiFetch(`${API_BASE}/api/newsletters/${targetId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((nl) => {
        if (nl && nl.id) {
          setNewsletters((prev) => (prev.some((n) => n.id === nl.id) ? prev : [nl, ...prev]));
          applySelection(nl);
        }
      })
      .catch((err) => console.warn("Failed to fetch deep-linked newsletter:", err));
  }, [idParam, shouldEdit, newsletters]);

  useEffect(() => {
    if (selected && !isLiveEditing) {
      setEditedTitle(selected.title || "");
      setEditedContent(selected.content || {});
    }
  }, [selected?.id]);

  const handleToggleLiveEdit = () => {
    if (!selected) return;
    if (selected.mailchimp_status === "sent") {
      setSnack({
        open: true,
        msg: "Sent newsletters cannot be edited. Broadcast records are locked.",
        severity: "warning",
      });
      return;
    }
    if (!isLiveEditing) {
      setEditedTitle(selected.title || "");
      setEditedContent(selected.content || {});
      setIsLiveEditing(true);
    } else {
      setIsLiveEditing(false);
    }
  };


  const handleSaveLiveEdit = async () => {
    if (!selected) return;
    if (selected.mailchimp_status === "sent") {
      setSnack({
        open: true,
        msg: "Cannot save changes to a newsletter that was already sent.",
        severity: "error",
      });
      return;
    }
    setIsSavingLive(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/newsletters/${selected.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editedTitle,
          content: editedContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to save newsletter.");
      }
      setSelected(data.newsletter);
      setNewsletters((prev) =>
        prev.map((n) => (n.id === data.newsletter.id ? data.newsletter : n))
      );
      setIsLiveEditing(false);
      setSnack({
        open: true,
        msg: "Newsletter updated and saved in real-time!",
        severity: "success",
      });
    } catch (err) {
      setSnack({
        open: true,
        msg: err.message || "Failed to save changes",
        severity: "error",
      });
    } finally {
      setIsSavingLive(false);
    }
  };

  const handleCancelLiveEdit = () => {
    setEditedTitle(selected?.title || "");
    setEditedContent(selected?.content || {});
    setIsLiveEditing(false);
  };

  const handleCampaignSent = (result) => {
    let msg = "Campaign successfully sent via Mailchimp!";
    if (result.action === "draft") {
      msg = "Draft campaign successfully created in Mailchimp!";
    } else if (result.action === "scheduled") {
      msg = "Campaign successfully scheduled in Mailchimp!";
    }
    setSnack({
      open: true,
      msg,
      severity: "success",
    });
    fetchNewsletters(true);
  };


  const selectedItemBg  = isDark ? "#1e3a5f" : "#dbeafe";
  const selectedItemBdr = "#3b82f6";

  return (
    <Box sx={{ width: "100%", overflowX: "hidden" }}>
      {/* Header */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: { xs: 3, md: 4 }, flexWrap: "wrap", gap: 1.5 }}>
        <Typography sx={{ fontWeight: "bold", color: C.text,
          fontSize: { xs: "1.2rem", sm: "1.4rem", md: "1.5rem" } }}>
          Newsletter
        </Typography>

        <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap", rowGap: 1 }}>
          <Button
            variant="contained"
            startIcon={genRunning
              ? <CircularProgress size={14} sx={{ color: "inherit" }} />
              : <AutoAwesomeIcon sx={{ fontSize: 16 }} />}
            onClick={openKeywordDialog}
            disabled={genRunning}
            sx={{
              textTransform: "none",
              fontSize: "0.82rem",
              fontWeight: 600,
              bgcolor: "#3b82f6",
              boxShadow: "none",
              "&:hover": { bgcolor: "#2563eb", boxShadow: "none" },
              "&.Mui-disabled": { bgcolor: "#3b82f6", color: "#fff", opacity: 0.7 },
            }}
          >
            {genRunning ? "Generating…" : "Generate Newsletters"}
          </Button>

          <Button
            variant="outlined"
            startIcon={<PeopleIcon sx={{ fontSize: 16 }} />}
            onClick={() => setAudienceModalOpen(true)}
            sx={{
              textTransform: "none",
              fontSize: "0.82rem",
              fontWeight: 600,
              borderColor: C.border,
              color: C.text,
              "&:hover": { borderColor: "#3b82f6", bgcolor: C.hover },
            }}
          >
            Manage Audiences
          </Button>
        </Stack>
      </Box>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", py: 12 }}>
          <CircularProgress sx={{ color: "#3b82f6" }} />
        </Box>
      ) : newsletters.length === 0 ? (
        <Card sx={{ bgcolor: C.card, border: `1px solid ${C.border}`, borderRadius: 2, boxShadow: C.shadow }}>
          <CardContent sx={{ py: 8, textAlign: "center" }}>
            <AutoAwesomeIcon sx={{ color: C.border, fontSize: 56, mb: 2 }} />
            <Typography sx={{ color: C.text, fontWeight: 700, mb: 1 }}>
              No Newsletters Yet
            </Typography>
            <Typography variant="body2" sx={{ color: C.textMuted, maxWidth: 420, mx: "auto" }}>
              Run a Google News collection → approve the data via webhook →
              the AI will automatically generate a newsletter here.
            </Typography>
            <Box sx={{ mt: 3, p: 2, bgcolor: C.cardInner, borderRadius: 2,
              border: `1px solid ${C.border}`, maxWidth: 500, mx: "auto", textAlign: "left" }}>
              <Typography variant="caption" sx={{ color: "#3b82f6", fontWeight: 700,
                display: "block", mb: 1 }}>
                HOW IT WORKS
              </Typography>
              {[
                "1. Go to Monitoring → run Google News",
                "2. Results are sent to your webhook URL for review",
                "3. External system approves via POST /webhook/google-news/response",
                "4. Articles saved → AI generates one newsletter → appears here",
                "5. Edit any paragraphs live in real-time or send directly via Mailchimp",
              ].map((s, i) => (
                <Typography key={i} variant="caption" sx={{ color: C.textMuted,
                  display: "block", mb: 0.5 }}>
                  {s}
                </Typography>
              ))}
            </Box>
          </CardContent>
        </Card>
      ) : (
        <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" },
          gap: 3, width: "100%", alignItems: "flex-start", minWidth: 0 }}>

          {/* Left sidebar — collapsible, sticky */}
          <Box sx={{
            width: sidebarOpen ? { xs: "100%", md: "280px" } : { xs: "100%", md: "44px" },
            flexShrink: 0,
            transition: "width 0.2s ease",
            position: { md: "sticky" }, top: 0,
            maxHeight: { md: "calc(100vh - 56px - 64px)" },
            display: "flex", flexDirection: "column",
            overflowX: "hidden",
            minWidth: 0,
          }}>
            <Card sx={{ bgcolor: C.card, border: `1px solid ${C.border}`, borderRadius: 2, boxShadow: C.shadow,
              display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>

              {/* Sidebar header — always visible */}
              <Box sx={{
                display: "flex", alignItems: "center",
                justifyContent: sidebarOpen ? "space-between" : "center",
                px: sidebarOpen ? 1.5 : 0.5, py: 1,
                borderBottom: `1px solid ${C.border}`, flexShrink: 0,
              }}>
                {sidebarOpen && (
                  <Box>
                    <Typography variant="subtitle2" sx={{ color: C.text, fontWeight: 600, fontSize: "0.82rem" }}>
                      Generated Newsletters
                    </Typography>
                    <Typography variant="caption" sx={{ color: C.textMuted, fontSize: "0.68rem" }}>
                      {newsletters.length} newsletter{newsletters.length !== 1 ? "s" : ""}
                    </Typography>
                  </Box>
                )}
                <Tooltip title={sidebarOpen ? "Collapse" : "Expand"} placement={isMobile ? "bottom" : "right"}>
                  <IconButton size="small" onClick={toggleSidebar}
                    sx={{ color: C.textMuted, p: 0.5, "&:hover": { color: C.text } }}>
                    {isMobile
                      ? (sidebarOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />)
                      : (sidebarOpen ? <ChevronLeftIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />)
                    }
                  </IconButton>
                </Tooltip>
              </Box>

              {/* Newsletter list — only when open */}
              {sidebarOpen && (
              <>
                {/* Date filter */}
                <Box sx={{ px: 1.5, pt: 1.2, pb: 0.8, flexShrink: 0 }}>
                  <TextField
                    type="date"
                    size="small"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <CalendarTodayIcon sx={{ fontSize: 13, color: C.textMuted }} />
                        </InputAdornment>
                      ),
                      endAdornment: dateFilter ? (
                        <InputAdornment position="end">
                          <IconButton size="small" onClick={() => setDateFilter("")}
                            sx={{ p: 0.2, color: C.textMuted }}>
                            <CloseIcon sx={{ fontSize: 13 }} />
                          </IconButton>
                        </InputAdornment>
                      ) : null,
                    }}
                    sx={{
                      width: "100%",
                      "& .MuiInputBase-root": {
                        bgcolor: C.cardInner, fontSize: "0.75rem", color: C.text,
                        "& fieldset": { borderColor: C.border },
                        "&:hover fieldset": { borderColor: C.textMuted },
                        "&.Mui-focused fieldset": { borderColor: "#3b82f6" },
                      },
                      "& input[type='date']::-webkit-calendar-picker-indicator": {
                        filter: isDark ? "invert(1)" : "none", opacity: 0.5, cursor: "pointer",
                      },
                    }}
                  />
                </Box>

                <CardContent sx={{ p: { xs: 2, md: 1.5 }, flex: 1, overflowY: "auto" }}>
                  <Stack spacing={1}>
                    {(dateFilter
                      ? newsletters.filter(nl => (nl.article_date || "").startsWith(dateFilter))
                      : newsletters
                    ).map((nl) => (
                      <SidebarNewsletterEntry
                        key={nl.id}
                        nl={nl}
                        isSelected={selected?.id === nl.id}
                        onSelect={() => {
                          setSelected(nl);
                          if (typeof window !== "undefined" && window.innerWidth < 960) setSidebarOpen(false);
                        }}
                        onDelete={handleDelete}
                        formatDate={formatDate}
                        selectedItemBg={selectedItemBg}
                        selectedItemBdr={selectedItemBdr}
                        C={C}
                      />
                    ))}
                  </Stack>
                </CardContent>
              </>
              )}
            </Card>
          </Box>

          {/* Right — preview */}
          <Box sx={{ flex: 1, minWidth: 0, overflowX: "hidden" }}>
            {selected ? (
              <Card sx={{ bgcolor: C.card, border: `1px solid ${C.border}`,
                borderRadius: 2, boxShadow: C.shadow }}>

                {/* Preview header with live edit title, edit button, send, campaign and copy buttons */}
                <Box sx={{
                  display: "flex", alignItems: "center",
                  justifyContent: "space-between",
                  borderBottom: `1px solid ${C.border}`,
                  px: 2, py: 1.25,
                  flexWrap: "wrap", gap: 1,
                }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", flex: 1, minWidth: 0 }}>
                    {isLiveEditing ? (
                      <TextField
                        size="small"
                        value={editedTitle}
                        onChange={(e) => setEditedTitle(e.target.value)}
                        placeholder="Newsletter Subject / Title..."
                        sx={{
                          flex: 1,
                          minWidth: 200,
                          "& .MuiInputBase-root": {
                            bgcolor: isDark ? "#0f172a" : "#f8fafc",
                            fontSize: "0.88rem",
                            color: C.text,
                            fontWeight: 600,
                            "& fieldset": { borderColor: "#3b82f6" },
                          },
                        }}
                      />
                    ) : (
                      <Typography variant="subtitle1" sx={{ color: C.text, fontWeight: 600,
                        fontSize: { xs: "0.85rem", md: "0.95rem" } }}>
                        {selected.title}
                      </Typography>
                    )}
                    {selected.mailchimp_status === "sent" && (
                      <Tooltip
                        title={
                          selected.mailchimp_sent_at
                            ? `Sent on ${formatDate(selected.mailchimp_sent_at.slice(0, 10))}`
                            : "Broadcasted via Mailchimp"
                        }
                        placement="top"
                      >
                        <Chip
                          icon={<MarkEmailReadIcon style={{ fontSize: 13 }} />}
                          label="Mailchimp: Sent"
                          size="small"
                          color="success"
                          variant="outlined"
                          sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600, cursor: "default" }}
                        />
                      </Tooltip>
                    )}
                    {selected.mailchimp_status === "draft" && (
                      <Chip
                        icon={<DraftsIcon style={{ fontSize: 13, color: "#f59e0b" }} />}
                        label="Mailchimp: Draft"
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          color: "#f59e0b",
                          borderColor: "#f59e0b",
                          border: "1px solid",
                          bgcolor: "rgba(245, 158, 11, 0.08)",
                        }}
                      />
                    )}
                    {selected.mailchimp_status === "scheduled" && (
                      <Chip
                        icon={<AccessTimeIcon style={{ fontSize: 13 }} />}
                        label="Mailchimp: Scheduled"
                        size="small"
                        color="info"
                        variant="outlined"
                        sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
                      />
                    )}
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Tooltip
                      title={
                        selected.mailchimp_status === "sent"
                          ? "Sent newsletters cannot be edited (locked)"
                          : isLiveEditing
                          ? "Exit Live Edit Mode"
                          : "Live Edit Newsletter in Real-Time"
                      }
                      placement="top"
                    >
                      <span>
                        <IconButton
                          size="small"
                          onClick={handleToggleLiveEdit}
                          disabled={selected.mailchimp_status === "sent"}
                          sx={{
                            color: isLiveEditing ? "#3b82f6" : "#94a3b8",
                            bgcolor: isLiveEditing ? "rgba(59, 130, 246, 0.12)" : "transparent",
                            border: "1px solid",
                            borderColor: isLiveEditing ? "#3b82f6" : "#334155",
                            borderRadius: 1,
                            p: 0.6,
                            "&:hover": { borderColor: "#3b82f6", color: "#3b82f6" },
                            "&.Mui-disabled": { opacity: 0.4, borderColor: "#334155", color: "#64748b" },
                          }}
                        >
                          {selected.mailchimp_status === "sent" ? (
                            <LockIcon sx={{ fontSize: 16 }} />
                          ) : (
                            <EditIcon sx={{ fontSize: 16 }} />
                          )}
                        </IconButton>
                      </span>
                    </Tooltip>


                    <Tooltip
                      title={
                        selected.mailchimp_status === "sent"
                          ? "Already broadcasted via Mailchimp"
                          : "Send via Mailchimp Immediately"
                      }
                      placement="top"
                    >
                      <span>
                        <IconButton
                          size="small"
                          onClick={() => {
                            if (selected.mailchimp_status === "sent") return;
                            setCampaignModalMode("send");
                            setCampaignModalOpen(true);
                          }}
                          disabled={selected.mailchimp_status === "sent"}
                          sx={{
                            color: "#94a3b8",
                            border: "1px solid",
                            borderColor: "#334155",
                            borderRadius: 1,
                            p: 0.6,
                            "&:hover": { borderColor: "#3b82f6", color: "#3b82f6" },
                            "&.Mui-disabled": { opacity: 0.4, borderColor: "#334155", color: "#64748b" },
                          }}
                        >
                          <SendIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </span>
                    </Tooltip>

                    <Tooltip
                      title={
                        selected.mailchimp_status === "sent"
                          ? "Already broadcasted via Mailchimp"
                          : "Save as Draft in Mailchimp"
                      }
                      placement="top"
                    >
                      <span>
                        <IconButton
                          size="small"
                          onClick={() => {
                            if (selected.mailchimp_status === "sent") return;
                            setCampaignModalMode("draft");
                            setCampaignModalOpen(true);
                          }}
                          disabled={selected.mailchimp_status === "sent"}
                          sx={{
                            color: "#94a3b8",
                            border: "1px solid",
                            borderColor: "#334155",
                            borderRadius: 1,
                            p: 0.6,
                            "&:hover": { borderColor: "#f59e0b", color: "#f59e0b" },
                            "&.Mui-disabled": { opacity: 0.4, borderColor: "#334155", color: "#64748b" },
                          }}
                        >
                          <DraftsIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </span>
                    </Tooltip>

                    {selected.mailchimp_status === "sent" && (
                      <Tooltip title="View Mailchimp Analytics" placement="top">
                        <IconButton
                          size="small"
                          onClick={() => setReportModalOpen(true)}
                          sx={{
                            color: "#94a3b8",
                            border: "1px solid",
                            borderColor: "#334155",
                            borderRadius: 1,
                            p: 0.6,
                            "&:hover": { borderColor: "#10b981", color: "#10b981" },
                          }}
                        >
                          <BarChartIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </Tooltip>
                    )}

                    <CopyButton newsletter={selected} />
                  </Box>
                </Box>

                <Box sx={{ p: { xs: 2, md: 3 }, bgcolor: C.cardInner }}>

                  <RenderedNewsletter
                    newsletter={selected}
                    isEditing={isLiveEditing}
                    editedContent={editedContent}
                    onContentChange={setEditedContent}
                    onSave={handleSaveLiveEdit}
                    onCancel={handleCancelLiveEdit}
                    isSaving={isSavingLive}
                  />
                </Box>
              </Card>
            ) : (
              <Card sx={{ bgcolor: C.card, border: `1px solid ${C.border}`,
                borderRadius: 2, height: "100%", display: "flex",
                alignItems: "center", justifyContent: "center", boxShadow: C.shadow }}>
                <Box sx={{ textAlign: "center", py: 8 }}>
                  <ArticleIcon sx={{ color: C.border, fontSize: 48, mb: 2 }} />
                  <Typography variant="body2" sx={{ color: C.textSub }}>
                    Select a newsletter from the left to preview it
                  </Typography>
                </Box>
              </Card>
            )}
          </Box>
        </Box>
      )}

      {/* Modals & Alerts */}
      <MailchimpCampaignModal
        open={campaignModalOpen}
        onClose={() => setCampaignModalOpen(false)}
        newsletter={selected}
        mode={campaignModalMode}
        onCampaignSent={handleCampaignSent}
        C={C}
      />


      <MailchimpReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        newsletter={selected}
        C={C}
      />

      <AudienceManagementModal
        open={audienceModalOpen}
        onClose={() => setAudienceModalOpen(false)}
        onInspectAudience={(aud) => setInspectAudience(aud)}
        C={C}
      />

      <AudienceMembersModal
        open={Boolean(inspectAudience)}
        onClose={() => setInspectAudience(null)}
        audience={inspectAudience}
        C={C}
      />

      {/* Generate Newsletters keyword popup — shown before a run. Keywords are
          saved to the "newsletter" list as they are added / edited / deleted. */}
      <Dialog open={kwDialog.open} onClose={closeKeywordDialog} maxWidth="sm" fullWidth
        PaperProps={{ sx: { bgcolor: C.card, border: `1px solid ${C.border}`, borderRadius: 2 } }}>
        <DialogTitle sx={{ color: C.text, fontWeight: 700, fontSize: "1.05rem", pr: 6 }}>
          Generate Newsletters
          <IconButton
            aria-label="Close"
            onClick={closeKeywordDialog}
            disabled={kwDialog.busy}
            size="small"
            sx={{ position: "absolute", top: 12, right: 12, color: C.textMuted }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: C.textMuted, mb: 2 }}>
            Google News will be searched for these keywords and the articles sent to Teams for approval.
            Keywords are saved for next time. Click a keyword to edit it.
          </Typography>

          <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
            <TextField
              fullWidth size="small"
              placeholder="Add keywords, comma separated — e.g. cloud backup, school IT, ransomware"
              value={kwDialog.input}
              onChange={(e) => patchKw({ input: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); if (!kwDialog.busy) addKeywordsFromInput(); }
              }}
              disabled={kwDialog.loading}
              // readOnly (not disabled) while saving, so the box keeps focus and
              // the user can keep typing right after pressing Enter.
              InputProps={{ readOnly: kwDialog.busy, sx: { color: C.text } }}
            />
            <Button
              variant="outlined"
              startIcon={<AddIcon sx={{ fontSize: 16 }} />}
              onClick={addKeywordsFromInput}
              disabled={kwDialog.loading || kwDialog.busy || !parseKeywordInput(kwDialog.input).length}
              sx={{ textTransform: "none", whiteSpace: "nowrap" }}
            >
              Add
            </Button>
          </Stack>

          {kwDialog.loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
              <CircularProgress size={24} />
            </Box>
          ) : kwDialog.list.length === 0 ? (
            <Typography variant="body2" sx={{ color: C.textMuted, textAlign: "center", py: 2 }}>
              No keywords yet — add some above.
            </Typography>
          ) : (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
              {kwDialog.list.map((k) => (
                kwDialog.editingId === k.id ? (
                  <TextField
                    key={k.id}
                    size="small"
                    autoFocus
                    value={kwDialog.editValue}
                    onChange={(e) => patchKw({ editValue: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); saveKeywordEdit(); }
                      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelKeywordEdit(); }
                    }}
                    onBlur={saveKeywordEdit}
                    sx={{ minWidth: 180 }}
                    // readOnly (not disabled) while saving: disabling drops focus,
                    // so after an error (e.g. duplicate) Esc would close the popup
                    // instead of cancelling the edit.
                    InputProps={{ readOnly: kwDialog.busy, sx: { color: C.text, height: 32, fontSize: "0.85rem" } }}
                  />
                ) : (
                  <Chip
                    key={k.id}
                    label={k.keyword}
                    onClick={() => startKeywordEdit(k)}
                    onDelete={() => deleteKeyword(k.id)}
                    disabled={kwDialog.busy}
                    sx={{ color: C.text, border: `1px solid ${C.border}`, bgcolor: "transparent" }}
                  />
                )
              ))}
            </Box>
          )}

          <Divider sx={{ my: 2.5, borderColor: C.border }} />

          <TextField
            label="Articles per keyword"
            size="small"
            value={kwDialog.limit}
            onChange={(e) => patchKw({ limit: e.target.value.replace(/[^\d]/g, "") })}
            disabled={kwDialog.loading || kwDialog.busy}
            error={limitInvalid}
            helperText={limitInvalid
              ? `Enter a number from 1 to ${MAX_PER_KEYWORD}, or leave empty`
              : `Newest articles first. Leave empty for the maximum (${MAX_PER_KEYWORD}).`}
            placeholder={String(MAX_PER_KEYWORD)}
            inputProps={{ inputMode: "numeric", pattern: "[0-9]*" }}
            InputLabelProps={{ shrink: true, sx: { color: C.textMuted } }}
            InputProps={{ sx: { color: C.text } }}
            FormHelperTextProps={{ sx: { color: limitInvalid ? undefined : C.textMuted, ml: 0 } }}
            sx={{ width: 260 }}
          />

          {kwDialog.error && (
            <Alert severity="error" sx={{ mt: 2 }} onClose={() => patchKw({ error: "" })}>
              {kwDialog.error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Typography variant="caption" sx={{ color: C.textMuted, mr: "auto" }}>
            {kwDialog.list.length} keyword{kwDialog.list.length === 1 ? "" : "s"}
          </Typography>
          <Button onClick={closeKeywordDialog} disabled={kwDialog.busy} sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<AutoAwesomeIcon sx={{ fontSize: 16 }} />}
            onClick={confirmGenerate}
            disabled={
              kwDialog.loading || kwDialog.busy || kwDialog.editingId !== null || limitInvalid ||
              (kwDialog.list.length === 0 && !parseKeywordInput(kwDialog.input).length)
            }
            sx={{ textTransform: "none", fontWeight: 600, bgcolor: "#3b82f6", boxShadow: "none",
              "&:hover": { bgcolor: "#2563eb", boxShadow: "none" } }}
          >
            Generate
          </Button>
        </DialogActions>
      </Dialog>

      {/* Generate Newsletters popup — closable via ✕, Esc, or clicking outside.
          Closing only hides it; the run keeps going in the background. */}
      <Dialog open={genPopup.open} onClose={closeGenPopup} maxWidth="xs" fullWidth
        PaperProps={{ sx: { bgcolor: C.card, border: `1px solid ${C.border}`, borderRadius: 2 } }}>
        <IconButton
          aria-label="Close"
          onClick={closeGenPopup}
          size="small"
          sx={{ position: "absolute", top: 8, right: 8, color: C.textMuted }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
        <DialogContent sx={{ textAlign: "center", pt: 4, pb: 3.5, px: 4 }}>
          {genPopup.stage === "started" && (
            <>
              <CircularProgress size={40} sx={{ color: "#3b82f6", mb: 2 }} />
              <Typography sx={{ color: C.text, fontWeight: 700, fontSize: "1.05rem", mb: 0.75 }}>
                Article collection started on {genPopup.keywordCount} keyword{genPopup.keywordCount === 1 ? "" : "s"}
                {" · "}
                {`up to ${genPopup.perKeywordLimit ?? MAX_PER_KEYWORD} per keyword`}
              </Typography>
              <Typography variant="body2" sx={{ color: C.textMuted }}>
                You can close this. We'll let you know when the articles are sent to Teams.
              </Typography>
            </>
          )}
          {genPopup.stage === "sent" && (
            <>
              <CheckCircleIcon sx={{ color: "#22c55e", fontSize: 48, mb: 1.5 }} />
              <Typography sx={{ color: C.text, fontWeight: 700, fontSize: "1.05rem", mb: 0.75 }}>
                Articles sent on Teams
              </Typography>
              <Typography variant="body2" sx={{ color: C.textMuted }}>
                {genPopup.articleCount} article{genPopup.articleCount === 1 ? " is" : "s are"} waiting for your approval in Teams
                {genPopup.cardParts > 1
                  ? `, split across ${genPopup.cardParts} cards — approve each card separately.`
                  : "."}{" "}
                Approved newsletters will appear here automatically.
              </Typography>
            </>
          )}
          {genPopup.stage === "empty" && (
            <>
              <ErrorOutlineIcon sx={{ color: "#f59e0b", fontSize: 48, mb: 1.5 }} />
              <Typography sx={{ color: C.text, fontWeight: 700, fontSize: "1.05rem", mb: 0.75 }}>
                No articles found
              </Typography>
              <Typography variant="body2" sx={{ color: C.textMuted }}>
                Google News returned no articles for your keywords, so nothing was sent to Teams.
              </Typography>
            </>
          )}
          {genPopup.stage === "error" && (
            <>
              <ErrorOutlineIcon sx={{ color: "#ef4444", fontSize: 48, mb: 1.5 }} />
              <Typography sx={{ color: C.text, fontWeight: 700, fontSize: "1.05rem", mb: 0.75 }}>
                Newsletter generation failed
              </Typography>
              <Typography variant="body2" sx={{ color: C.textMuted, wordBreak: "break-word" }}>
                {genPopup.error}
              </Typography>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Snackbar
        open={snack.open}
        autoHideDuration={5000}
        onClose={() => setSnack((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setSnack((prev) => ({ ...prev, open: false }))}
          severity={snack.severity}
          sx={{ width: "100%" }}
        >
          {snack.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
};


export default Newsletter;

