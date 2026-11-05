import React from "react";
import { motion } from "framer-motion";

export type PlantStage =
  | "Germination"
  | "Seedling"
  | "Vegetative"
  | "Mature"
  | "Harvest"
  | "Flowering"
  | "Fruiting";

export type PlantSpecies = "Lettuce" | "Spinach" | "Tomato" | "Coriander" | "Basil";

interface PlantSVGProps {
  stageId: PlantStage;
  cropType?: PlantSpecies;
  color: string;
  isActive: boolean;
}

export const PlantSVG: React.FC<PlantSVGProps> = ({
  stageId,
  cropType = "Lettuce",
  color,
  isActive,
}) => {
  // ───────────────────────────────────────────────────────────────────────────
  // TOMATO UNIQUE STAGES
  // ───────────────────────────────────────────────────────────────────────────
  if (cropType === "Tomato") {
    if (stageId === "Seedling") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-tom-seed" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <motion.g
            filter="url(#glow-tom-seed)"
            animate={isActive ? { scale: [1, 1.05, 1], y: [0, -1, 0] } : {}}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
          >
            {/* Rockwool Plug Indicator */}
            <rect x="185" y="68" width="24" height="22" rx="2" fill={color} fillOpacity={0.15} stroke={color} strokeWidth="1" strokeDasharray="2 2" />
            {/* Hypocotyl Stem */}
            <motion.path
              d="M 197 68 C 197 50, 199 36, 197 22"
              stroke={color}
              strokeWidth="2.8"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2 }}
            />
            {/* Paired Narrow Cotyledon Leaves */}
            <path
              d="M 197 22 C 178 12, 170 20, 180 28 C 190 34, 195 26, 197 22 Z"
              fill={color}
              fillOpacity={isActive ? 0.45 : 0.25}
              stroke={color}
              strokeWidth="1.5"
            />
            <path
              d="M 197 22 C 216 12, 224 20, 214 28 C 204 34, 199 26, 197 22 Z"
              fill={color}
              fillOpacity={isActive ? 0.45 : 0.25}
              stroke={color}
              strokeWidth="1.5"
            />
            {/* Emerging First True Leaf Serration */}
            <path d="M 197 20 L 197 8 L 200 13 Z" fill={color} opacity={0.9} />
            {/* Taproot */}
            <motion.path
              d="M 197 90 C 197 102, 202 114, 198 128"
              stroke={color}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path d="M 197 98 C 185 104, 175 110, 168 116" stroke={color} strokeWidth="1.2" opacity="0.8" />
            <path d="M 197 108 C 210 114, 220 118, 228 122" stroke={color} strokeWidth="1.2" opacity="0.8" />
          </motion.g>
          {isActive && (
            <motion.circle
              cx="197"
              cy="22"
              r="2.5"
              fill="#ffffff"
              animate={{ scale: [1, 1.8, 1], opacity: [0.6, 1, 0.6] }}
              transition={{ repeat: Infinity, duration: 2 }}
            />
          )}
        </svg>
      );
    }

    if (stageId === "Vegetative") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-tom-veg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-tom-veg)" stroke={color}>
            {/* Thick Main Stem */}
            <path d="M 198 130 Q 199 80 195 20" strokeWidth="3.8" strokeLinecap="round" />
            {/* Branching Petioles with Compound Leaflets */}
            <g fill={color} fillOpacity={isActive ? 0.4 : 0.2} strokeWidth="1.2">
              {/* Left Branch */}
              <path d="M 197 90 C 175 85, 155 80, 138 70" strokeWidth="2" />
              <ellipse cx="140" cy="68" rx="8" ry="4" transform="rotate(-25 140 68)" />
              <ellipse cx="155" cy="74" rx="7" ry="3.5" transform="rotate(-20 155 74)" />
              <ellipse cx="170" cy="80" rx="6" ry="3" transform="rotate(-15 170 80)" />

              {/* Right Branch */}
              <path d="M 197 70 C 220 65, 240 60, 258 48" strokeWidth="2" />
              <ellipse cx="255" cy="46" rx="8" ry="4" transform="rotate(25 255 46)" />
              <ellipse cx="240" cy="54" rx="7" ry="3.5" transform="rotate(20 240 54)" />
              <ellipse cx="222" cy="60" rx="6" ry="3" transform="rotate(15 222 60)" />

              {/* Upper Terminal Leaves */}
              <ellipse cx="195" cy="18" rx="7" ry="12" />
              <ellipse cx="185" cy="24" rx="6" ry="10" transform="rotate(-30 185 24)" />
              <ellipse cx="205" cy="24" rx="6" ry="10" transform="rotate(30 205 24)" />
            </g>
            {/* Dense Hydro Taproots */}
            <path d="M 198 128 L 198 138" strokeWidth="3" />
            <path d="M 198 115 C 160 120, 120 126, 80 134" strokeWidth="1.5" opacity="0.8" />
            <path d="M 198 118 C 230 122, 260 126, 280 134" strokeWidth="1.5" opacity="0.8" />
          </g>
        </svg>
      );
    }

    if (stageId === "Flowering") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-tom-flw" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-tom-flw)">
            {/* Sturdy Stem */}
            <path d="M 198 130 Q 199 70 196 25" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
            {/* Flowering Truss Lateral */}
            <path d="M 197 65 C 175 62, 155 58, 145 45" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
            {/* 3 Yellow Star-Shaped Blossoms */}
            <motion.g
              animate={isActive ? { scale: [1, 1.08, 1] } : {}}
              transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
            >
              {/* Blossom 1 */}
              <g transform="translate(145, 45)">
                <polygon
                  points="0,-9 2.5,-3 8,-3 3.5,1 5.5,8 0,3.5 -5.5,8 -3.5,1 -8,-3 -2.5,-3"
                  fill="#fef08a"
                  stroke="#eab308"
                  strokeWidth="0.8"
                />
                <circle cx="0" cy="0" r="2" fill="#ca8a04" />
              </g>
              {/* Blossom 2 */}
              <g transform="translate(162, 54)">
                <polygon
                  points="0,-7 2,-2.5 6,-2.5 2.5,1 4,6 0,2.5 -4,6 -2.5,1 -6,-2.5 -2,-2.5"
                  fill="#fef08a"
                  stroke="#eab308"
                  strokeWidth="0.8"
                />
                <circle cx="0" cy="0" r="1.6" fill="#ca8a04" />
              </g>
              {/* Blossom 3 */}
              <g transform="translate(178, 60)">
                <polygon
                  points="0,-8 2,-3 7,-3 3,1 5,7 0,3 -5,7 -3,1 -7,-3 -2,-3"
                  fill="#fef08a"
                  stroke="#eab308"
                  strokeWidth="0.8"
                />
                <circle cx="0" cy="0" r="1.8" fill="#ca8a04" />
              </g>
            </motion.g>
            {/* Surrounding Foliage */}
            <path d="M 197 50 C 222 45, 245 40, 260 30" stroke={color} strokeWidth="1.8" />
            <path d="M 260 30 C 270 25, 265 15, 250 20 Z" fill={color} fillOpacity={0.3} stroke={color} strokeWidth="1" />
          </g>
          {isActive && (
            <motion.circle
              cx="145"
              cy="45"
              r="16"
              stroke="#facc15"
              strokeWidth="0.8"
              strokeDasharray="2 4"
              animate={{ rotate: 360, scale: [0.9, 1.15, 0.9] }}
              transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
              style={{ transformOrigin: "145px 45px" }}
            />
          )}
        </svg>
      );
    }

    // stageId === "Fruiting"
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-tom-frt" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#glow-tom-frt)">
          {/* Main Vine */}
          <path d="M 200 130 Q 202 60 196 25" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
          {/* Truss Branch */}
          <path d="M 198 65 C 175 65, 155 72, 138 85" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          {/* Cluster of Ripening Cherry Tomatoes */}
          <motion.g
            animate={isActive ? { y: [0, -1.5, 0] } : {}}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
          >
            {/* Tomato 1: Large Ripened Red */}
            <g transform="translate(138, 88)">
              <circle cx="0" cy="0" r="14" fill="#ef4444" stroke="#b91c1c" strokeWidth="1.5" />
              <ellipse cx="-4" cy="-5" rx="4" ry="2" fill="#ffffff" fillOpacity={0.5} />
              {/* Green Calyx Star Crown */}
              <polygon points="0,-14 2,-11 6,-14 3,-10 7,-8 2,-8 0,-5 -2,-8 -7,-8 -3,-10 -6,-14 -2,-11" fill="#22c55e" />
            </g>
            {/* Tomato 2: Medium Orange */}
            <g transform="translate(164, 78)">
              <circle cx="0" cy="0" r="11" fill="#f97316" stroke="#c2410c" strokeWidth="1.2" />
              <ellipse cx="-3" cy="-4" rx="3" ry="1.5" fill="#ffffff" fillOpacity={0.4} />
              <polygon points="0,-11 2,-9 5,-11 2,-8 5,-6 2,-6 0,-4 -2,-6 -5,-6 -2,-8 -5,-11 -2,-9" fill="#22c55e" />
            </g>
            {/* Tomato 3: Small Turning Yellow */}
            <g transform="translate(186, 70)">
              <circle cx="0" cy="0" r="8.5" fill="#eab308" stroke="#a16207" strokeWidth="1" />
              <ellipse cx="-2" cy="-3" rx="2" ry="1" fill="#ffffff" fillOpacity={0.4} />
              <polygon points="0,-8 1,-6 4,-8 2,-5 4,-4 1,-4 0,-3 -1,-4 -4,-4 -2,-5 -4,-8 -1,-6" fill="#22c55e" />
            </g>
          </motion.g>
        </g>
        {isActive && (
          <motion.circle
            cx="138"
            cy="88"
            r="16"
            stroke="#ef4444"
            strokeWidth="0.8"
            strokeDasharray="3 3"
            animate={{ scale: [1, 1.25, 1], opacity: [0.6, 0.1, 0.6] }}
            transition={{ repeat: Infinity, duration: 2.2 }}
          />
        )}
      </svg>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // SPINACH UNIQUE STAGES
  // ───────────────────────────────────────────────────────────────────────────
  if (cropType === "Spinach") {
    if (stageId === "Germination") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-sp-germ" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-sp-germ)" stroke={color}>
            {/* Splitting Spinach Seed Capsule */}
            <ellipse cx="195" cy="65" rx="8" ry="6" fill={color} fillOpacity={0.4} strokeWidth="1.8" />
            <path d="M 189 65 Q 195 60 201 65" stroke="#ffffff" strokeWidth="1.2" />
            {/* Emerging Radicle */}
            <motion.path
              d="M 195 71 C 195 85, 201 100, 197 118"
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.5 }}
            />
            {/* Fine lateral rootlets */}
            <path d="M 196 90 C 185 98, 175 106, 165 114" strokeWidth="1.2" opacity="0.85" />
            <path d="M 198 102 C 210 110, 220 116, 230 120" strokeWidth="1.2" opacity="0.85" />
          </g>
          {isActive && (
            <motion.circle
              cx="195"
              cy="65"
              r="18"
              stroke={color}
              strokeWidth="0.8"
              strokeDasharray="3 4"
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
              style={{ transformOrigin: "195px 65px" }}
            />
          )}
        </svg>
      );
    }

    if (stageId === "Seedling") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-sp-seed" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-sp-seed)" stroke={color}>
            {/* Upright True Leaves */}
            <motion.g
              animate={isActive ? { scale: [1, 1.05, 1] } : {}}
              transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
              style={{ transformOrigin: "198px 75px" }}
            >
              {/* Left Oval Leaf */}
              <path
                d="M 198 75 C 178 55, 168 35, 183 20 C 198 10, 203 35, 198 75 Z"
                fill={color}
                fillOpacity={isActive ? 0.45 : 0.25}
                strokeWidth="1.8"
              />
              {/* Right Oval Leaf */}
              <path
                d="M 198 75 C 218 55, 228 35, 213 20 C 198 10, 193 35, 198 75 Z"
                fill={color}
                fillOpacity={isActive ? 0.45 : 0.25}
                strokeWidth="1.8"
              />
              {/* Center Small True Leaf */}
              <path d="M 198 75 C 195 50, 195 38, 198 32 C 201 38, 201 50, 198 75 Z" fill={color} fillOpacity={0.6} />
            </motion.g>
            {/* Stem & Dense Taproot */}
            <path d="M 198 75 L 198 125" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M 198 92 C 181 102, 168 112, 153 120" strokeWidth="1.2" opacity="0.8" />
            <path d="M 198 98 C 213 108, 228 116, 243 122" strokeWidth="1.2" opacity="0.8" />
          </g>
        </svg>
      );
    }

    if (stageId === "Vegetative") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-sp-veg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-sp-veg)" stroke={color}>
            {/* Dense Savoyed Crinkled Foliage */}
            <g fill={color} fillOpacity={isActive ? 0.4 : 0.2} strokeWidth="1.4">
              <path d="M 198 85 C 153 70, 133 45, 118 25 C 143 20, 173 45, 198 85 Z" />
              <path d="M 198 85 C 243 70, 263 45, 278 25 C 253 20, 223 45, 198 85 Z" />
              <path d="M 198 85 C 173 50, 173 20, 198 10 C 223 20, 223 50, 198 85 Z" />
              <path d="M 198 85 C 138 88, 113 70, 98 55 C 123 55, 158 72, 198 85 Z" />
              <path d="M 198 85 C 258 88, 283 70, 298 55 C 273 55, 238 72, 198 85 Z" />
            </g>
            {/* Savoying Leaf Vein Texture */}
            <path d="M 158 55 Q 143 45 128 32" strokeWidth="1" opacity="0.7" />
            <path d="M 238 55 Q 253 45 268 32" strokeWidth="1" opacity="0.7" />
            {/* Dense Root System */}
            <path d="M 198 85 L 198 128" strokeWidth="3" />
            <path d="M 198 100 C 158 108, 123 118, 83 128" strokeWidth="1.4" opacity="0.8" />
            <path d="M 198 102 C 238 108, 268 118, 298 128" strokeWidth="1.4" opacity="0.8" />
          </g>
        </svg>
      );
    }

    // stageId === "Harvest" or "Mature"
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-sp-harv" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#glow-sp-harv)" stroke={color}>
          {/* Broad, Full Spinach Canopy Ready for Harvest */}
          <motion.g
            animate={isActive ? { scale: [1, 1.03, 1] } : {}}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
            style={{ transformOrigin: "198px 75px" }}
          >
            <g fill={color} fillOpacity={isActive ? 0.45 : 0.25} strokeWidth="1.4">
              <path d="M 198 75 C 143 60, 118 35, 103 12 C 133 10, 168 35, 198 75 Z" />
              <path d="M 198 75 C 253 60, 278 35, 293 12 C 263 10, 228 35, 198 75 Z" />
              <path d="M 198 75 C 168 40, 168 8, 198 2 C 228 8, 228 40, 198 75 Z" />
              <path d="M 198 75 C 128 80, 93 60, 78 45 C 108 45, 148 65, 198 75 Z" />
              <path d="M 198 75 C 268 80, 303 60, 318 45 C 288 45, 248 65, 198 75 Z" />
            </g>
            {/* Harvest Scissors / Cutline Icon */}
            <line x1="153" y1="88" x2="243" y2="88" stroke="#facc15" strokeWidth="1.8" strokeDasharray="4 3" />
            <text x="173" y="84" fill="#facc15" fontSize="8" fontFamily="monospace" fontWeight="bold">CUT</text>
          </motion.g>
          {/* Roots */}
          <path d="M 198 88 L 198 130" strokeWidth="3" opacity="0.8" />
          <path d="M 198 105 C 143 110, 93 118, 43 128" strokeWidth="1.4" opacity="0.8" />
          <path d="M 198 105 C 253 110, 303 118, 353 128" strokeWidth="1.4" opacity="0.8" />
        </g>
      </svg>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // CORIANDER UNIQUE STAGES
  // ───────────────────────────────────────────────────────────────────────────
  if (cropType === "Coriander") {
    if (stageId === "Germination") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-cor-germ" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-cor-germ)" stroke={color}>
            {/* Split Coriander Mericarp Seed */}
            <circle cx="195" cy="72" r="6" fill="#78350f" stroke="#ca8a04" strokeWidth="1.5" />
            <path d="M 195 66 L 195 78" stroke="#fde047" strokeWidth="0.8" strokeDasharray="1.5 1.5" />

            {/* Emerging Upright Hypocotyl Sprout */}
            <motion.path
              d="M 195 66 C 195 50, 192 40, 195 28"
              stroke={color}
              strokeWidth="2.6"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2 }}
            />

            {/* Paired Oblong Cotyledons & Central Notched Leaflet */}
            <motion.g
              animate={isActive ? { scale: [1, 1.08, 1], y: [0, -1, 0] } : {}}
              transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}
              style={{ transformOrigin: "195px 28px" }}
            >
              <ellipse cx="184" cy="24" rx="10" ry="5.5" fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.3" transform="rotate(-18, 184, 24)" />
              <ellipse cx="206" cy="24" rx="10" ry="5.5" fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.3" transform="rotate(18, 206, 24)" />
              {/* Miniature Notched True Cilantro Leaflet in center */}
              <path d="M 195 27 C 191 22, 190 16, 195 12 C 200 16, 199 22, 195 27 Z" fill={color} opacity={0.9} />
              <circle cx="191" cy="16" r="1.2" fill={color} />
              <circle cx="199" cy="16" r="1.2" fill={color} />
            </motion.g>

            {/* Descending Taproot */}
            <motion.path
              d="M 195 78 C 195 92, 200 106, 195 122"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path d="M 195 96 C 185 103, 175 110, 166 116" strokeWidth="1.2" opacity="0.8" />
            <path d="M 195 104 C 205 111, 215 117, 224 122" strokeWidth="1.2" opacity="0.8" />
          </g>
          {isActive && (
            <motion.circle
              cx="195"
              cy="28"
              r="18"
              stroke="#22c55e"
              strokeWidth="0.8"
              strokeDasharray="2 3"
              animate={{ rotate: 360, scale: [0.95, 1.15, 0.95] }}
              transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
              style={{ transformOrigin: "195px 28px" }}
            />
          )}
        </svg>
      );
    }

    if (stageId === "Seedling") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-cor-seed" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-cor-seed)" stroke={color}>
            {/* Slender Stalks with Early Fan Leaflets */}
            <motion.g
              animate={isActive ? { scale: [1, 1.05, 1] } : {}}
              transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
              style={{ transformOrigin: "198px 80px" }}
            >
              {/* Petioles */}
              <path d="M 198 80 Q 185 50 170 35" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M 198 80 Q 211 50 226 35" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M 198 80 L 198 25" strokeWidth="2" strokeLinecap="round" />

              {/* Serrated Leaflet Fans */}
              <g fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.2">
                <path d="M 170 35 C 160 30, 155 18, 165 14 C 175 10, 180 25, 170 35 Z" />
                <path d="M 226 35 C 236 30, 241 18, 231 14 C 221 10, 216 25, 226 35 Z" />
                <path d="M 198 25 C 190 18, 192 8, 198 5 C 204 8, 206 18, 198 25 Z" />
              </g>
            </motion.g>
            {/* Taproot */}
            <path d="M 198 80 L 198 126" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 198 96 C 182 106, 172 114, 158 120" strokeWidth="1.2" opacity="0.8" />
            <path d="M 198 102 C 214 110, 224 116, 238 120" strokeWidth="1.2" opacity="0.8" />
          </g>
        </svg>
      );
    }

    if (stageId === "Vegetative") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-cor-veg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-cor-veg)" stroke={color}>
            {/* Radiating Slender Stalks */}
            <g strokeWidth="1.6" strokeLinecap="round">
              <path d="M 198 85 Q 165 60 140 40" />
              <path d="M 198 85 Q 180 50 168 25" />
              <path d="M 198 85 L 198 20" strokeWidth="2" />
              <path d="M 198 85 Q 216 50 228 25" />
              <path d="M 198 85 Q 231 60 256 40" />
            </g>
            {/* Finely Dissected Incised Cilantro Leaf Blades */}
            <g fill={color} fillOpacity={isActive ? 0.45 : 0.25} strokeWidth="1.2">
              <path d="M 140 40 C 120 35, 115 18, 130 15 C 145 12, 150 28, 140 40 Z" />
              <path d="M 168 25 C 153 18, 155 5, 168 5 C 181 5, 178 18, 168 25 Z" />
              <path d="M 198 20 C 188 12, 192 2, 198 2 C 204 2, 208 12, 198 20 Z" />
              <path d="M 228 25 C 243 18, 241 5, 228 5 C 215 5, 218 18, 228 25 Z" />
              <path d="M 256 40 C 276 35, 281 18, 266 15 C 251 12, 246 28, 256 40 Z" />
            </g>
            {/* Roots */}
            <path d="M 198 85 L 198 128" strokeWidth="2.5" />
            <path d="M 198 100 C 160 108, 125 116, 85 126" strokeWidth="1.4" opacity="0.8" />
            <path d="M 198 102 C 236 108, 271 116, 311 126" strokeWidth="1.4" opacity="0.8" />
          </g>
        </svg>
      );
    }

    // stageId === "Harvest" or "Mature"
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-cor-harv" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#glow-cor-harv)" stroke={color}>
          {/* Dense Coriander Bush Ready for Harvesting */}
          <motion.g
            animate={isActive ? { scale: [1, 1.03, 1] } : {}}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
            style={{ transformOrigin: "198px 80px" }}
          >
            <g strokeWidth="1.8" strokeLinecap="round">
              <path d="M 198 80 Q 155 50 120 30" />
              <path d="M 198 80 Q 175 42 155 15" />
              <path d="M 198 80 L 198 10" strokeWidth="2.2" />
              <path d="M 198 80 Q 221 42 241 15" />
              <path d="M 198 80 Q 241 50 276 30" />
            </g>
            <g fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.2">
              <circle cx="120" cy="30" r="10" />
              <circle cx="155" cy="15" r="9" />
              <circle cx="198" cy="10" r="11" />
              <circle cx="241" cy="15" r="9" />
              <circle cx="276" cy="30" r="10" />
            </g>
            {/* Cut Line */}
            <line x1="150" y1="80" x2="246" y2="80" stroke="#facc15" strokeWidth="1.8" strokeDasharray="4 3" />
            <text x="178" y="76" fill="#facc15" fontSize="8" fontFamily="monospace" fontWeight="bold">HARVEST</text>
          </motion.g>
          {/* Taproot */}
          <path d="M 198 80 L 198 128" strokeWidth="2.5" />
          <path d="M 198 100 C 155 110, 108 118, 60 128" strokeWidth="1.2" opacity="0.8" />
          <path d="M 198 100 C 241 110, 288 118, 336 128" strokeWidth="1.2" opacity="0.8" />
        </g>
      </svg>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // BASIL UNIQUE STAGES
  // ───────────────────────────────────────────────────────────────────────────
  if (cropType === "Basil") {
    if (stageId === "Germination") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-bas-germ" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-bas-germ)" stroke={color}>
            {/* Swelling Mucilaginous Gel Aura */}
            <circle cx="195" cy="72" r="13" fill={color} fillOpacity={0.18} stroke={color} strokeWidth="1" strokeDasharray="3 3" />
            {/* Dark Basil Seed Core */}
            <circle cx="195" cy="72" r="5.5" fill="#18181b" stroke={color} strokeWidth="1.5" />

            {/* Emerging Upright Hypocotyl Sprout */}
            <motion.path
              d="M 195 68 C 195 50, 192 40, 195 30"
              stroke={color}
              strokeWidth="2.8"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2 }}
            />

            {/* Paired Rounded Basil Cotyledon Leaves */}
            <motion.g
              animate={isActive ? { scale: [1, 1.08, 1], y: [0, -1, 0] } : {}}
              transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}
              style={{ transformOrigin: "195px 30px" }}
            >
              <ellipse cx="184" cy="26" rx="10" ry="6.5" fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.4" transform="rotate(-15, 184, 26)" />
              <ellipse cx="206" cy="26" rx="10" ry="6.5" fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.4" transform="rotate(15, 206, 26)" />
              <circle cx="195" cy="27" r="2" fill="#86efac" />
            </motion.g>

            {/* Emerging Radicle Taproot */}
            <motion.path
              d="M 195 78 C 195 92, 198 106, 194 122"
              strokeWidth="2.4"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.4 }}
            />
            <path d="M 195 96 C 185 103, 177 110, 168 116" strokeWidth="1.2" opacity="0.85" />
            <path d="M 195 104 C 205 111, 215 117, 224 121" strokeWidth="1.2" opacity="0.85" />
          </g>
          {isActive && (
            <motion.circle
              cx="195"
              cy="28"
              r="18"
              stroke="#a855f7"
              strokeWidth="0.8"
              strokeDasharray="2 3"
              animate={{ rotate: 360, scale: [0.95, 1.15, 0.95] }}
              transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
              style={{ transformOrigin: "195px 28px" }}
            />
          )}
        </svg>
      );
    }

    if (stageId === "Seedling") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-bas-seed" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-bas-seed)" stroke={color}>
            {/* Square Stem */}
            <rect x="196" y="45" width="4" height="35" rx="1" fill={color} fillOpacity={0.5} strokeWidth="1.5" />
            {/* Opposite Decussate Cupped Leaves */}
            <motion.g
              animate={isActive ? { scale: [1, 1.05, 1] } : {}}
              transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
              style={{ transformOrigin: "198px 45px" }}
            >
              {/* Left Cup-shaped Leaf */}
              <path
                d="M 196 48 C 175 40, 160 25, 170 15 C 185 8, 195 28, 196 48 Z"
                fill={color}
                fillOpacity={isActive ? 0.45 : 0.25}
                strokeWidth="1.6"
              />
              {/* Right Cup-shaped Leaf */}
              <path
                d="M 200 48 C 221 40, 236 25, 226 15 C 211 8, 201 28, 200 48 Z"
                fill={color}
                fillOpacity={isActive ? 0.45 : 0.25}
                strokeWidth="1.6"
              />
            </motion.g>
            {/* Fibrous Roots */}
            <path d="M 198 80 L 198 125" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 198 95 C 184 105, 175 115, 160 122" strokeWidth="1.2" opacity="0.8" />
            <path d="M 198 100 C 212 110, 221 118, 236 122" strokeWidth="1.2" opacity="0.8" />
          </g>
        </svg>
      );
    }

    if (stageId === "Vegetative") {
      return (
        <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
          <defs>
            <filter id="glow-bas-veg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#glow-bas-veg)" stroke={color}>
            {/* Upright Square Stem */}
            <line x1="198" y1="90" x2="198" y2="20" strokeWidth="4" strokeLinecap="round" />
            {/* Tier 1: Lower Decussate Pair */}
            <g fill={color} fillOpacity={isActive ? 0.4 : 0.2} strokeWidth="1.4">
              <path d="M 198 70 C 155 65, 130 50, 140 35 C 160 25, 188 48, 198 70 Z" />
              <path d="M 198 70 C 241 65, 266 50, 256 35 C 236 25, 208 48, 198 70 Z" />
            </g>
            {/* Tier 2: Upper Decussate Pair (Rotated Perspective) */}
            <g fill={color} fillOpacity={isActive ? 0.5 : 0.3} strokeWidth="1.4">
              <path d="M 198 45 C 175 35, 165 20, 175 10 C 190 5, 195 25, 198 45 Z" />
              <path d="M 198 45 C 221 35, 231 20, 221 10 C 206 5, 201 25, 198 45 Z" />
            </g>
            {/* Root Mass */}
            <path d="M 198 90 L 198 128" strokeWidth="2.5" />
            <path d="M 198 102 C 160 110, 126 118, 88 128" strokeWidth="1.4" opacity="0.8" />
            <path d="M 198 104 C 236 110, 270 118, 308 128" strokeWidth="1.4" opacity="0.8" />
          </g>
        </svg>
      );
    }

    // stageId === "Harvest" or "Mature"
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-bas-harv" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#glow-bas-harv)" stroke={color}>
          {/* Dense Basil Bush with Inflorescence Bud */}
          <motion.g
            animate={isActive ? { scale: [1, 1.03, 1] } : {}}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
            style={{ transformOrigin: "198px 80px" }}
          >
            <line x1="198" y1="80" x2="198" y2="15" strokeWidth="4" strokeLinecap="round" />
            {/* Multi-tier Branching Foliage */}
            <g fill={color} fillOpacity={isActive ? 0.45 : 0.25} strokeWidth="1.4">
              <ellipse cx="150" cy="55" rx="20" ry="12" transform="rotate(-20 150 55)" />
              <ellipse cx="246" cy="55" rx="20" ry="12" transform="rotate(20 246 55)" />
              <ellipse cx="165" cy="30" rx="16" ry="10" transform="rotate(-15 165 30)" />
              <ellipse cx="231" cy="30" rx="16" ry="10" transform="rotate(15 231 30)" />
            </g>
            {/* Purple Floral Spire Tip */}
            <g transform="translate(198, 12)">
              <circle cx="0" cy="-6" r="3" fill="#c084fc" />
              <circle cx="-3" cy="-2" r="2.5" fill="#a855f7" />
              <circle cx="3" cy="-2" r="2.5" fill="#a855f7" />
              <circle cx="0" cy="2" r="2" fill="#c084fc" />
            </g>
            {/* Cut Line */}
            <line x1="150" y1="65" x2="246" y2="65" stroke="#facc15" strokeWidth="1.8" strokeDasharray="4 3" />
            <text x="178" y="61" fill="#facc15" fontSize="8" fontFamily="monospace" fontWeight="bold">PINCH</text>
          </motion.g>
          {/* Roots */}
          <path d="M 198 80 L 198 128" strokeWidth="2.5" />
          <path d="M 198 100 C 155 110, 108 118, 60 128" strokeWidth="1.4" opacity="0.8" />
          <path d="M 198 100 C 241 110, 288 118, 336 128" strokeWidth="1.4" opacity="0.8" />
        </g>
      </svg>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // LETTUCE (DEFAULT BOTANICAL ENGINE)
  // ───────────────────────────────────────────────────────────────────────────
  if (stageId === "Germination") {
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-germ-sci" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <motion.circle
          cx="170"
          cy="65"
          r="48"
          stroke={color}
          strokeWidth="0.8"
          strokeDasharray="4 6 12 4"
          opacity={isActive ? 0.65 : 0.3}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 24, ease: "linear" }}
        />
        <motion.circle
          cx="170"
          cy="65"
          r="36"
          stroke={color}
          strokeWidth="0.6"
          strokeDasharray="2 8 4 2"
          opacity={isActive ? 0.5 : 0.25}
          animate={{ rotate: -360 }}
          transition={{ repeat: Infinity, duration: 16, ease: "linear" }}
        />

        <motion.g filter="url(#glow-germ-sci)" stroke={color} strokeLinecap="round" fill="none">
          <motion.path
            d="M 230 5 C 220 30, 200 45, 170 55"
            strokeWidth="4"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.5, ease: "easeOut" }}
          />
          <motion.path
            d="M 170 55 C 130 60, 70 50, 15 55"
            strokeWidth="3"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.8, delay: 0.2 }}
          />
          <motion.path
            d="M 170 55 C 140 80, 85 105, 30 120"
            strokeWidth="2.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 0.4 }}
          />
          <motion.path
            d="M 170 55 C 200 80, 240 95, 270 108"
            strokeWidth="2.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 0.5 }}
          />
        </motion.g>

        {isActive && (
          <motion.circle
            cx="170"
            cy="55"
            r="3"
            fill="#ffffff"
            animate={{ scale: [1, 2, 1], opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 2 }}
          />
        )}
      </svg>
    );
  }

  if (stageId === "Seedling") {
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-seedling" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#glow-seedling)" stroke={color} strokeLinecap="round">
          <path d="M 170 80 C 170 50, 180 30, 195 20" strokeWidth="3" />
          <path d="M 170 80 C 160 50, 140 35, 120 30" strokeWidth="2.5" />
          <path d="M 170 80 L 170 125" strokeWidth="2.5" />
          <path d="M 170 95 C 150 105, 130 115, 100 120" strokeWidth="1.2" opacity="0.8" />
          <path d="M 170 100 C 190 110, 210 115, 240 120" strokeWidth="1.2" opacity="0.8" />
        </g>
      </svg>
    );
  }

  if (stageId === "Vegetative") {
    return (
      <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
        <defs>
          <filter id="glow-veg" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#glow-veg)" stroke={color}>
          <g fill={color} fillOpacity={isActive ? 0.35 : 0.2} strokeWidth="1.4">
            <path d="M 170 85 C 130 70, 110 40, 90 20 C 120 18, 150 45, 170 85 Z" />
            <path d="M 170 85 C 210 70, 230 40, 250 20 C 220 18, 190 45, 170 85 Z" />
            <path d="M 170 85 C 150 45, 150 15, 170 5 C 190 15, 190 45, 170 85 Z" />
          </g>
          <path d="M 170 85 L 170 128" strokeWidth="3" />
          <path d="M 170 98 C 130 108, 95 118, 55 128" strokeWidth="1.4" opacity="0.8" />
          <path d="M 170 100 C 210 108, 245 118, 285 128" strokeWidth="1.4" opacity="0.8" />
        </g>
      </svg>
    );
  }

  // stageId === "Mature" or "Harvest" (Lettuce)
  return (
    <svg viewBox="0 0 280 140" className="w-full h-full preserve-3d overflow-visible" fill="none">
      <defs>
        <filter id="glow-mature" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#glow-mature)" stroke={color}>
        <motion.g
          animate={isActive ? { scale: [1, 1.03, 1] } : {}}
          transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
          style={{ transformOrigin: "170px 75px" }}
        >
          <g fill={color} fillOpacity={isActive ? 0.45 : 0.25} strokeWidth="1.4">
            <path d="M 170 75 C 115 55, 90 30, 70 8 C 105 8, 140 35, 170 75 Z" />
            <path d="M 170 75 C 225 55, 250 30, 270 8 C 235 8, 200 35, 170 75 Z" />
            <path d="M 170 75 C 140 35, 140 5, 170 0 C 200 5, 200 35, 170 75 Z" />
            <path d="M 170 75 C 95 75, 65 55, 45 40 C 80 40, 120 60, 170 75 Z" />
            <path d="M 170 75 C 245 75, 275 55, 295 40 C 260 40, 220 60, 170 75 Z" />
          </g>
        </motion.g>
        <path d="M 170 85 L 170 130" strokeWidth="3" opacity="0.8" />
        <path d="M 170 100 C 115 108, 65 118, 15 128" strokeWidth="1.4" opacity="0.8" />
        <path d="M 170 100 C 225 108, 275 118, 325 128" strokeWidth="1.4" opacity="0.8" />
      </g>
    </svg>
  );
};
