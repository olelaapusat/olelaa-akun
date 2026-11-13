// File .woff (bukan .woff2) supaya bisa dibaca opentype.js saat teks diubah jadi kurva.
import poppins from "@fontsource/poppins/files/poppins-latin-400-normal.woff?url"
import montserrat from "@fontsource/montserrat/files/montserrat-latin-400-normal.woff?url"
import bebas_neue from "@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff?url"
import anton from "@fontsource/anton/files/anton-latin-400-normal.woff?url"
import oswald from "@fontsource/oswald/files/oswald-latin-400-normal.woff?url"
import roboto from "@fontsource/roboto/files/roboto-latin-400-normal.woff?url"
import playfair_display from "@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff?url"
import dancing_script from "@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff?url"
import pacifico from "@fontsource/pacifico/files/pacifico-latin-400-normal.woff?url"
import lobster from "@fontsource/lobster/files/lobster-latin-400-normal.woff?url"
export const FONT_WOFF: Record<string, string> = {
  "Poppins": poppins,
  "Montserrat": montserrat,
  "Bebas Neue": bebas_neue,
  "Anton": anton,
  "Oswald": oswald,
  "Roboto": roboto,
  "Playfair Display": playfair_display,
  "Dancing Script": dancing_script,
  "Pacifico": pacifico,
  "Lobster": lobster,
}
