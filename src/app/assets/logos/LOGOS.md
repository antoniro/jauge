# Brand logos

The files in this folder are the logos of the ten largest gas station banners in Quebec. Jauge shows them, small, inside its own round badge, so that a station can be recognised at a glance.

**They are not ours.** Each logo is a trademark of its owner, and several are also protected by copyright. They are **not covered by the MIT licence** of this repository: the licence applies to the code, not to these files. Jauge is not affiliated with, sponsored by or endorsed by any of these companies.

**Removed on request.** If you own one of these marks and want it taken out, open an issue on the repository: the logo will be removed and the stations will show the plain pump icon instead.

## How they are used

- A logo is never recoloured, cropped into, stretched or redrawn. It is only scaled, and placed in the middle of a white disc.
- When a banner has a compact mark of its own (a shell, an owl, a triangle), that mark is used, because the badge is 22 to 46 px wide. A wordmark is used only when it is the banner's only logo.
- Every other station, with or without a banner, shows one neutral pump icon. Never initials, never a logo drawn by us.

## Where each file comes from

All files were fetched on 2 December 2026. "Status" is what the source page says, not legal advice.

| File | Banner | What it is | Source | Status on the source | Owner of the mark |
|---|---|---|---|---|---|
| `esso.svg` | Esso | The oval logo | [Wikimedia Commons, "Esso textlogo.svg"](https://commons.wikimedia.org/wiki/File:Esso_textlogo.svg) | Tagged "PD-textlogo" (public domain, too simple for copyright) and trademarked | Imperial Oil in Canada, Exxon Mobil Corporation elsewhere |
| `petro-canada.svg` | Petro-Canada | The full logo: maple leaf and name | [Wikimedia Commons, "Petro-Canada logo.svg"](https://commons.wikimedia.org/wiki/File:Petro-Canada_logo.svg) | Tagged "PD-textlogo" and trademarked | Suncor Energy |
| `shell.svg` | Shell | The pecten (the shell alone) | [shell.ca](https://www.shell.ca/fr_ca.html), the site's own icon (`favicon.svg`) | No licence given: all rights reserved | Shell |
| `ultramar.webp` | Ultramar | The square logo: eagle and name | [journie.ca/ultramar](https://journie.ca/ultramar/qc-fr), the page's header (`UltramarLogo.svg`); ultramar.ca leads there | "© Parkland Corporation. Ultramar est une marque déposée de Valero, utilisée sous licence." | Valero; used under licence by Parkland |
| `harnois.webp` | Harnois | The red mark alone | [harnoisenergies.com](https://harnoisenergies.com/fr/), the site's own icon (`256x256.png`) | "© Harnois Énergies. Tous les droits sont réservés." | Harnois Énergies |
| `irving.svg` | Irving | The full logo: name between two chevrons | [irvingoil.com](https://www.irvingoil.com/fr-CA), the site's header (`logo__irvingoil.svg`) | "© Irving Oil": all rights reserved | Irving Oil |
| `sonic.webp` | Sonic | The full logo: three bars and name | [energiesonic.com](https://energiesonic.com/), `logo_sonic_p.png` | "© Sonic. Tous droits réservés." | Énergies Sonic |
| `couche-tard.svg` | Couche-Tard | The owl in its circle | [Wikimedia Commons, "Couche-Tard Logo.svg"](https://commons.wikimedia.org/wiki/File:Couche-Tard_Logo.svg) | Tagged "PD-textlogo" and trademarked | Alimentation Couche-Tard |
| `crevier.svg` | Crevier | The full logo, French version | [crevier.ca](https://www.crevier.ca/fr/), the site's header | "Tous droits réservés © Crevier" | Groupe Crevier, which sold its fuel division to Parkland in 2021; we have not checked which of the two holds the mark today |
| `canadian-tire.webp` | Canadian Tire | The triangle alone | [corp.canadiantire.ca](https://corp.canadiantire.ca/English/home/default.aspx), the site's header (`CT-Brandmark-Standard-Primary-RGW-POS-RGB.png`) | No licence given: all rights reserved | Canadian Tire Corporation |

Notes:

- **Irving**: Wikimedia Commons also has this logo ("Irving Oil.svg"), marked public domain, in the brighter blue and red of older documents. The file here is the one Irving publishes today.
- **Shell and Ultramar** are drawings, not simple lettering: of the ten, they are the two most clearly protected by copyright as well as by trademark.
- **Couche-Tard**: Commons tags the owl as too simple for copyright. That is the opinion of the person who uploaded it, and an owl is more than lettering, so treat it like Shell and Ultramar.
- **Costco and Mobil** have stations too, but are not among the ten largest: they show the pump icon.

## What was done to the files

Nothing that changes how a logo looks.

- **SVG files**: cleaned with [svgo](https://svgo.dev) (comments, editor data and unused definitions removed, numbers shortened), then checked to contain no script, no event handler, no link to anything outside the file, no embedded font and no embedded image. The empty margin around a logo was removed by tightening the file's `viewBox`. Each result was rendered beside the original and compared.
- **WebP files**: the source had no clean vector file (Ultramar's SVG carries a 157 kB picture as its background; the others are PNG). The empty margin was trimmed and the picture was scaled down to three times its largest size in the app.
