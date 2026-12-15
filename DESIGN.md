# FloraBot design system

## Seasonal welcome — November 22

The customer home greeting uses a split photograph/invitation composition:
occasion photography on the left, seasonal copy and a forest-green catalog action on the
right. Phones stack the photograph above the invitation. Reuse the shared modal
for focus, Escape and scroll locking. The entrance unfolds once, the photograph
settles from a gentle zoom, and soft snowfall remains inside the photograph while open.
Date-based campaigns cover Christmas, New Year, Tet, Valentine and Women's Day;
each has its own image, copy, date label and once-per-browser storage key.
Christmas explicitly shows December 24–25 and ends on December 26.
Reduced motion shows the static composition. Preserve the campaign window,
once-per-browser display and development-only preview URL; no discount claims.

## Product detail — November 18

Use the existing botanical pattern under a pale overlay and white content surfaces.
Desktop pairs a product photograph filling its frame with name, product rating,
shop rating, reference price and quote/chat actions. Description and customer
reviews follow below. Mobile stacks the content and keeps the two main actions
in a bottom bar with safe-area spacing. The photograph opens in the shared modal.
The public catalog supplies one photograph; do not invent gallery angles.
Product and shop scores share the existing reviews query and update after a
review is submitted. Empty scores remain labelled as unrated. Review eligibility,
preorder quotation and walk-in kiosk navigation retain their existing API rules.
Tags sit beside the product information; omit the description section when empty.
Use bright yellow SVG stars (22px in the picker, 16px for scores), with 44px picker
targets and a textual score label. Show a single unrated message instead of empty
score summaries. Review photos use a Vietnamese upload control, optional preview
and removal; preserve the existing 2 MB image limit and submission payload.
The zoom modal shows the complete photograph without cropping. Display backend
averages as stars with review counts, without a visible numeric score or "/5".

## Slot rental surfaces — November 5

Operate mode. Rental now starts with two labelled numeric fields: Walk-in and
Pre-order demand. Show each annual unit price beside its explanation, then the
total slots, annual fee and 12-month term from handover. Quantity and zone are
fixed after submission; keep that constraint beside the final confirmation.
Reuse white surfaces, forest-green controls, Be Vietnam Pro and native form
controls. On phones, stack the two slot inputs; desktop uses two columns.
Manager pricing is a disclosure above the installation queue. Enrollment belongs
to a confirmed application and displays its immutable allocation. Historical
application prices are displayed from their saved snapshot. See
`docs/kiosk-slot-pricing.md` for behavior and verification boundaries.

## Shared site shell - October 11

The root Next layout now owns the query provider and shared public header/footer.
Marketing, catalog, account, receipt and authentication pages use the same green
wordmark, navigation, support links and responsive menu. Operations retain their
role-specific header/sidebar and reuse the brand and footer. Styles/fonts load in
one defined order so client navigation does not restyle a previously visited page.
Navigation uses Next links; the shell DOM and query cache survive route changes.
The footer is static and memoized; typing in page forms does not update the shell.

Taste direction: soft, approachable green/white, existing bouquet photography,
clear dark-green controls. Login copy is reduced to its heading, labelled fields,
recovery link and account alternatives. Introductory paragraphs, duplicate auth
tabs and image captions are removed. Validation and recovery guidance remain.

Session reads reuse data for 30 seconds. Connected realtime uses events; the
30-second whole-query poll only runs as a disconnected fallback. Explicit refresh,
reconnect, visibility recovery and the existing module-specific refreshes remain.
See docs/site-shell-verification.md for test coverage and limits.

## Operations dashboards

The operations manager workspace uses a dark green header with keyboard search
(Ctrl or Cmd + K), a grouped sidebar and white registers on a light grey canvas.
Below 1024px the sidebar becomes a menu. Narrow screens show labelled rows with
the action below each record. Detail drawers retain the list and its filters.

Admin, seller and staff share a white account header, forest-green grouped sidebar
and pale green work canvas. Desktop navigation stays available while scrolling;
at 900px and below it becomes an explicit disclosure with Escape focus recovery.
Active routes have a contrasting surface and aria-current. Business forms use the
same readable headings, persistent labels and controls of at least 44px.

Admin overview prioritizes open incidents, submitted staff reports and recent
flower requests. Seller overview shows active products, withdrawable/pending funds
and recent requests. Staff opens directly on assigned work, with a status filter
and a short workflow guide. Account metadata is secondary to actionable work.
Each overview feed loads and retries independently. Summaries use scoped API data,
identify first-page limits and never infer global totals from a partial page.
Missing balances are shown as unavailable, not zero. No decorative charts, motion,
new assets or new dependencies were introduced for these operational surfaces.

Verification and limits: docs/dashboard-accessibility.md.

## Authentication surfaces

The October 9 authentication revision uses one shared shell for member login,
registration, password recovery/reset and operations login. A white form sits on
a pale green canvas; a forest-green botanical panel and an existing bouquet photo
provide the desktop visual identity. At 800px and below the decorative panel is
hidden, so the form is the first task content. Public and staff authentication
retain their separate API realms.

Login/registration alternatives sit below the form. Labels are persistent;
password rules precede submission; errors are linked to individual fields; server
feedback receives focus. Inputs and primary actions have at least 52px height,
secondary controls at least 44px. Error states include text as well as color.
Password visibility affects both password fields during registration/reset.
Recovery confirmation preserves account privacy and offers a way to correct email.
Recovery tokens remain in memory after removal from the address bar. There is no
decorative motion in these forms. Existing flower assets retain their provenance
in docs/assets.md; this revision adds no generated imagery or third-party services.

## Established website direction

Latest user-approved direction: a botanical storefront with forest green, warm ivory and leaf-yellow highlights. Be Vietnam Pro throughout headings, body and wordmark, real flower photographs and an illustrated green conceptual cabinet. Screenprint floral graphics, coral accents and repeating botanical patterns give the landing its visual identity.

| Token  | Value               | Use                                            |
| ------ | ------------------- | ---------------------------------------------- |
| canvas | #fffdf7             | Main surface                                   |
| ink    | #183e2b             | Text and controls                              |
| brand  | #edf2d9             | Pale green sections                            |
| muted  | #495f4e             | Secondary text                                 |
| line   | #64735f             | Input and focus boundaries                     |
| accent | #e0ec9c             | Hero phrase, primary action and featured price |
| error  | oklch(0.43 0.17 28) | Error text                                     |

Landing headings, wordmark and photo captions: Be Vietnam Pro 800 for clear Vietnamese diacritics. Body: Be Vietnam Pro 400/600. Vietnamese and Latin glyphs self-hosted. The body, display and sans font tokens all use Be Vietnam Pro across public pages and role workspaces. Base 18px. Display maximum 6rem, tracking -0.025em. Text measure 70ch. Borders 1px; radius 12px for controls and structured panels. No nested cards.

Focus: 3px solid ink with 4px white offset; minimum 44px touch target. The hero reveals its conceptual illustration once over 750ms; reduced motion displays it immediately. Buttons move their arrow by 3px on hover, disabled under reduced motion. Content remains visible without JS. No repeating animation. Workflow images unfold once when they enter the viewport; botanical section connectors slide their print once, and gift results enter as a short staggered list. All spatial animation is omitted under reduced motion. Mobile navigation stays visible. Pricing uses two distinct plan cards on desktop and mobile, with prominent monthly prices and capacity badges. The financial section uses a dark green band. The marketing landing has no circled-i information disclosures; FAQ remains expandable. Privacy-specific disclosures remain on the policy page. Essential prices and demo notices remain visible. Gift suggestions are an always-visible photograph-and-form panel with three budget buttons; map tiles load only after the user opens the map.

Forms use persistent labels, text errors and status announcements. Native details for FAQ. Maps have an equivalent location list. Money is tabular and formatted with vi-VN locale. Privacy uses a sticky contents column on desktop and a compact two-column contents grid on mobile, with visible primary facts and optional technical details.

The landing prioritizes photographs over explanatory text: three large illustrated sales steps, an uncaptioned eleven-image floral collection, and large locally optimized Unsplash photographs beside management benefits and FAQ. Short descriptions explain who does what in the sales flow; the marketing landing omits optional information dropdowns; prices, slot limits, demo labels and form labels remain visible. Image alternatives preserve descriptions for assistive technology.

Copy names the actual service and section purpose: monthly slot rental, purchasing at the cabinet, locations, reference flower photographs, orders and sales funds. Avoid rhyming slogans, ambiguous promises, and flower photographs presented as process illustrations.

Hero title has two authored phrase lines. Headings use balanced wrapping and prohibit splitting inside words; paragraphs use pretty wrapping where supported. Text still reflows at 200% resize rather than forcing unbreakable oversized phrases.

References: https://developer.mozilla.org/en-US/docs/Web/CSS/text-wrap (balanced heading lines and pretty paragraphs), https://web.dev/articles/prefers-reduced-motion (motion preferences and vestibular accessibility). Automated contrast and keyboard checks validate the implementation, not complete accessibility conformance.

Graphic hierarchy: a low-opacity botanical repeat behind hero copy, a full-color floral divider, and muted patterned pricing and registration backgrounds. Solid surfaces keep prices and form controls legible; a coral underline emphasizes the service phrase. The hero illustration has descriptive alternative text; its visible concept caption was removed at the user's request. Assets use cx/gpt-image-2.5, generated through the user-selected local service on 2026-10-08.

Workflow layout keeps three columns above 1050px, image-and-text rows on tablet, and full-width stacked figures on mobile. Step numbers sit above the copy to preserve its reading width. Six understated section links connect the journey from workflow through pricing, locations, flowers, management, FAQ and registration. Footer links have scroll margins so keyboard focus remains fully visible.

Gift selection: a large bouquet photograph anchors a solid form surface. Recipient and occasion share a row only when space allows; tone and budget have full width. Budget buttons use compact 300k/500k/700k labels on mobile with complete currency accessible names. Changing any criteria clears obsolete results. Results retain existing budget/tag filtering and animate on each submit. The user requested removing visible demo captions from the collection and picker; asset provenance remains in docs/assets.md. Botanical repeats now connect workflow, locations, FAQ and collection with patterned section links.

Wide-screen surfaces: hero, botanical divider and landing sections extend edge to edge. Section padding keeps content at a 1310px measure while backgrounds cover 1920px and 2560px screens. Body also carries the botanical print so header/footer gutters are not empty white. Native Web Animations API sequences hero phrase lines and introduces section headings, workflow copy and large photographs once on intersection. No animation dependency is added; changing reduced-motion preferences cancels active entrance animations. Content remains visible if scripting fails.

Horizontal motion revision: hero phrase lines enter from opposite sides with 100ms sequencing. Section headings and workflow copy alternate direction by section/step; photographs translate horizontally with only a subtle scale change. Text has no vertical movement or clipping mask. Entrances take 1000-1100ms with cubic-bezier(.22,1,.36,1), while mobile travel is capped by viewport width. Workflow illustration masks reveal horizontally and result cards enter from the left. Main overflow uses clip to avoid transient horizontal scrollbars without creating a scrolling container. Reduced-motion behavior is preserved.

## Homepage — November 2, 2026

This user-approved, Casalana-inspired surface refinement supersedes the earlier homepage composition, typography weights and motion descriptions above. It retains FloraBot's green identity and Be Vietnam Pro without establishing new global tokens. The homepage uses a white canvas, soft green hero and supporting panels, restrained borders and regular/semibold type (400/600). The compact hero pairs its shopping action with the existing conceptual cabinet illustration; catalog photographs carry the product presentation.

The catalog preview follows the hero, with budget links, product names, reference prices and shop names. It uses actual catalog images; missing or failed images retain the visible “Ảnh minh họa” fallback label. The product grid has four columns on desktop and two on mobile, falling back to one below 360px. A three-step buyer guide and native FAQ disclosures follow the products. Seller information sits later on the page; rental pricing and the existing API-backed consultation form remain inside a native details disclosure that starts collapsed.

Homepage presentation is scoped to the storefront surface. The shared mobile header keeps the green wordmark, navigation trigger and signed-in identity on one compact row; the icon-only menu retains its accessible “Menu” name and disclosure state. These are local layout refinements, not a replacement of the wider brand system.
