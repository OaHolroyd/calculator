/** Symbol and name shown in the picker, with an optional custom engine binding in SI units. */
type ScientificConstant = {
  latex: string;
  symbol: string;
  name: string;
  aliases?: string;
  upright?: true;
  binding?: { name: string; value: string | number; latexAliases?: readonly string[] };
};

// Physical values follow 2022 CODATA. A LaTeX value preserves exact arithmetic where possible.
export const scientificConstants: readonly ScientificConstant[] = [
  { latex: "\\pi", symbol: "π", name: "Pi", aliases: "circle constant", upright: true },
  {
    latex: "e",
    symbol: "e",
    name: "Euler’s number",
    upright: true,
    aliases: "Napier’s constant natural logarithm base exponential constant",
  },
  {
    latex: "i",
    symbol: "i",
    name: "Imaginary unit",
    upright: true,
    aliases: "imaginary number j",
  },
  {
    latex: "\\varphi",
    symbol: "φ",
    name: "Golden ratio",
    upright: true,
    aliases: "phi varphi golden mean golden section divine proportion",
  },
  {
    latex: "\\gamma",
    symbol: "γ",
    name: "Euler–Mascheroni constant",
    upright: true,
    aliases: "Euler constant Euler gamma harmonic constant",
  },
  {
    latex: "\\operatorname*{G}_{Cat}",
    symbol: "G",
    name: "Catalan’s constant",
    upright: true,
    aliases: "Catalan G_Cat beta(2) Dirichlet beta",
    binding: { name: "CalculatorCatalanConstant", value: "\\operatorname{G}" },
  },
  {
    latex: "\\zeta(3)",
    symbol: "ζ(3)",
    name: "Apéry’s constant",
    upright: true,
    aliases: "Apery zeta(3) Riemann zeta of 3",
  },
  {
    latex: "\\operatorname*{K}",
    symbol: "K",
    name: "Khinchin’s constant",
    upright: true,
    aliases: "Khintchine Khinchin continued fraction",
    binding: { name: "CalculatorKhinchinConstant", value: 2.6854520010653064 },
  },
  {
    latex: "\\Omega",
    symbol: "Ω",
    name: "Omega constant",
    upright: true,
    aliases: "Lambert W(1) product log",
    binding: { name: "CalculatorOmegaConstant", value: 0.5671432904097839 },
  },
  {
    latex: "\\operatorname{c}",
    symbol: "c",
    name: "Speed of light in vacuum",
    aliases: "light speed",
    binding: { name: "CalculatorSpeedOfLight", value: "299792458" },
  },
  {
    latex: "\\operatorname*{G}",
    symbol: "G",
    name: "Newtonian constant of gravitation",
    aliases: "gravitational constant",
    binding: { name: "CalculatorGravitationalConstant", value: 6.6743e-11 },
  },
  {
    latex: "\\operatorname{g}_0",
    symbol: "g₀",
    name: "Standard gravity",
    aliases:
      "g0 gn standard acceleration of gravity gravitational acceleration",
    binding: { name: "CalculatorStandardGravity", value: "9.80665" },
  },
  {
    latex: "\\operatorname{h}",
    symbol: "h",
    name: "Planck constant",
    aliases: "Planck’s constant quantum of action",
    binding: {
      name: "CalculatorPlanckConstant",
      value: "6.62607015\\times 10^{-34}",
    },
  },
  {
    latex: "\\hbar",
    symbol: "ℏ",
    name: "Reduced Planck constant",
    aliases: "hbar h-bar ħ",
    binding: {
      name: "CalculatorReducedPlanckConstant",
      value: "\\frac{6.62607015\\times 10^{-34}}{2\\pi}",
    },
  },
  {
    latex: "\\operatorname*{e}_{el}",
    symbol: "e",
    name: "Elementary charge",
    aliases: "e_el electron charge magnitude",
    binding: {
      name: "CalculatorElementaryCharge",
      value: "1.602176634\\times 10^{-19}",
      latexAliases: ["\\operatorname*{e}"],
    },
  },
  {
    latex: "\\operatorname{N}_{A}",
    symbol: "N_A",
    name: "Avogadro constant",
    aliases: "na avogadro number",
    binding: {
      name: "CalculatorAvogadroConstant",
      value: "6.02214076\\times 10^{23}",
    },
  },
  {
    latex: "\\operatorname{k}_{B}",
    symbol: "k_B",
    name: "Boltzmann constant",
    aliases: "kb Boltzmann’s constant",
    binding: {
      name: "CalculatorBoltzmannConstant",
      value: "1.380649\\times 10^{-23}",
    },
  },
  {
    latex: "\\operatorname{R}",
    symbol: "R",
    name: "Molar gas constant",
    aliases: "ideal universal gas constant",
    binding: { name: "CalculatorMolarGasConstant", value: "8.31446261815324" },
  },
  // Electromagnetism.
  {
    latex: "\\varepsilon_0",
    symbol: "ε₀",
    name: "Vacuum electric permittivity",
    aliases: "electric constant permittivity of free space epsilon0 epsilon_0",
    binding: { name: "CalculatorVacuumPermittivity", value: 8.8541878188e-12 },
  },
  {
    latex: "\\mu_0",
    symbol: "μ₀",
    name: "Vacuum magnetic permeability",
    aliases: "magnetic constant permeability of free space mu0 mu_0",
    binding: { name: "CalculatorVacuumPermeability", value: 1.25663706127e-6 },
  },
  {
    latex: "\\operatorname{k}_{e}",
    symbol: "k_e",
    name: "Coulomb constant",
    aliases: "Coulomb’s constant electrostatic constant electric force ke",
    binding: {
      name: "CalculatorCoulombConstant",
      value: "\\frac{1}{4\\pi\\varepsilon_0}",
    },
  },
  {
    latex: "\\operatorname{Z}_0",
    symbol: "Z₀",
    name: "Vacuum impedance",
    aliases: "characteristic impedance of vacuum impedance of free space z0",
    binding: { name: "CalculatorVacuumImpedance", value: 376.730313412 },
  },
  {
    latex: "\\alpha",
    symbol: "α",
    name: "Fine-structure constant",
    aliases: "fine structure alpha Sommerfeld constant",
    binding: {
      name: "CalculatorFineStructureConstant",
      value: 7.2973525643e-3,
    },
  },
  {
    latex: "\\Phi_0",
    symbol: "Φ₀",
    name: "Magnetic flux quantum",
    aliases: "flux quantum fluxoid phi0",
    binding: {
      name: "CalculatorMagneticFluxQuantum",
      value: "\\frac{\\operatorname{h}}{2\\operatorname*{e}_{el}}",
    },
  },
  {
    latex: "\\operatorname*{G}_0",
    symbol: "G₀",
    name: "Conductance quantum",
    aliases: "quantum of conductance g0",
    binding: {
      name: "CalculatorConductanceQuantum",
      value: "\\frac{2(\\operatorname*{e}_{el})^2}{\\operatorname{h}}",
    },
  },
  {
    latex: "\\operatorname*{K}_{J}",
    symbol: "K_J",
    name: "Josephson constant",
    aliases: "Josephson frequency voltage kj",
    binding: {
      name: "CalculatorJosephsonConstant",
      value: "\\frac{2\\operatorname*{e}_{el}}{\\operatorname{h}}",
    },
  },
  {
    latex: "\\operatorname{R}_{K}",
    symbol: "R_K",
    name: "Von Klitzing constant",
    aliases: "quantum Hall resistance resistance quantum rk",
    binding: {
      name: "CalculatorVonKlitzingConstant",
      value: "\\frac{\\operatorname{h}}{(\\operatorname*{e}_{el})^2}",
    },
  },
  // Atomic and particle physics.
  {
    latex: "\\operatorname{m}_{e}",
    symbol: "m_e",
    name: "Electron mass",
    aliases: "electron rest mass me",
    binding: { name: "CalculatorElectronMass", value: 9.1093837139e-31 },
  },
  {
    latex: "\\operatorname{m}_{p}",
    symbol: "m_p",
    name: "Proton mass",
    aliases: "proton rest mass mp",
    binding: { name: "CalculatorProtonMass", value: 1.67262192595e-27 },
  },
  {
    latex: "\\operatorname{m}_{n}",
    symbol: "m_n",
    name: "Neutron mass",
    aliases: "neutron rest mass mn",
    binding: { name: "CalculatorNeutronMass", value: 1.67492750056e-27 },
  },
  {
    latex: "\\operatorname{m}_{\\mu}",
    symbol: "m_μ",
    name: "Muon mass",
    aliases: "muon rest mass mmu m_mu",
    binding: { name: "CalculatorMuonMass", value: 1.883531627e-28 },
  },
  {
    latex: "\\operatorname{u}",
    symbol: "u",
    name: "Atomic mass unit",
    upright: true,
    aliases: "unified atomic mass unit atomic mass constant dalton Da amu m_u",
    binding: { name: "CalculatorAtomicMassUnit", value: 1.66053906892e-27 },
  },
  {
    latex: "\\operatorname{a}_0",
    symbol: "a₀",
    name: "Bohr radius",
    aliases: "atomic unit of length bohr a0",
    binding: { name: "CalculatorBohrRadius", value: 5.29177210544e-11 },
  },
  {
    latex: "\\operatorname{R}_{\\infty}",
    symbol: "R_∞",
    name: "Rydberg constant",
    aliases: "Rydberg wavenumber r_infinity rinf",
    binding: { name: "CalculatorRydbergConstant", value: 10973731.568157 },
  },
  {
    latex: "\\operatorname{E}_{h}",
    symbol: "E_h",
    name: "Hartree energy",
    aliases: "hartree atomic unit of energy eh",
    binding: { name: "CalculatorHartreeEnergy", value: 4.359744722206e-18 },
  },
  {
    latex: "\\lambda_{C}",
    symbol: "λ_C",
    name: "Electron Compton wavelength",
    aliases: "Compton wavelength lambda_c",
    binding: {
      name: "CalculatorElectronComptonWavelength",
      value: 2.42631023538e-12,
    },
  },
  {
    latex: "\\mu_{B}",
    symbol: "μ_B",
    name: "Bohr magneton",
    aliases: "electron magneton mu_b mub",
    binding: { name: "CalculatorBohrMagneton", value: 9.2740100657e-24 },
  },
  {
    latex: "\\mu_{N}",
    symbol: "μ_N",
    name: "Nuclear magneton",
    aliases: "mu_n mun",
    binding: { name: "CalculatorNuclearMagneton", value: 5.0507837393e-27 },
  },
  // Thermodynamics and chemistry. The reference gas conditions are 273.15 K and 100 kPa.
  {
    latex: "\\operatorname*{F}",
    symbol: "F",
    name: "Faraday constant",
    aliases: "Faraday’s constant molar elementary charge",
    binding: {
      name: "CalculatorFaradayConstant",
      value: "\\operatorname{N}_{A}\\operatorname*{e}_{el}",
    },
  },
  {
    latex: "\\sigma",
    symbol: "σ",
    name: "Stefan–Boltzmann constant",
    aliases: "Stefan constant blackbody radiation sigma",
    binding: {
      name: "CalculatorStefanBoltzmannConstant",
      value:
        "\\frac{2\\pi^5(\\operatorname{k}_{B})^4}{15(\\operatorname{h})^3(\\operatorname{c})^2}",
    },
  },
  {
    latex: "\\operatorname{b}_{\\lambda}",
    symbol: "b_λ",
    name: "Wien wavelength displacement constant",
    aliases: "Wien’s displacement law wavelength lambda max b_lambda",
    binding: {
      name: "CalculatorWienWavelengthConstant",
      value: 2.8977719551851727e-3,
    },
  },
  {
    latex: "\\operatorname{b}_{\\nu}",
    symbol: "b_ν",
    name: "Wien frequency displacement constant",
    aliases: "Wien’s displacement law frequency nu max b_nu b prime",
    binding: {
      name: "CalculatorWienFrequencyConstant",
      value: 5.878925757646825e10,
    },
  },
  {
    latex: "\\operatorname{c}_1",
    symbol: "c₁",
    name: "First radiation constant",
    aliases: "radiation constant c1 Planck blackbody spectral exitance",
    binding: {
      name: "CalculatorFirstRadiationConstant",
      value: "2\\pi\\operatorname{h}(\\operatorname{c})^2",
    },
  },
  {
    latex: "\\operatorname{c}_2",
    symbol: "c₂",
    name: "Second radiation constant",
    aliases: "radiation constant c2 Planck blackbody",
    binding: {
      name: "CalculatorSecondRadiationConstant",
      value:
        "\\frac{\\operatorname{h}\\operatorname{c}}{\\operatorname{k}_{B}}",
    },
  },
  {
    latex: "\\operatorname{V}_{m}",
    symbol: "V_m",
    name: "Ideal-gas molar volume (273.15 K, 100 kPa)",
    aliases:
      "molar volume of ideal gas vm standard temperature pressure STP IUPAC 100kpa",
    binding: {
      name: "CalculatorIdealGasMolarVolume",
      value: "\\frac{273.15\\operatorname{R}}{100000}",
    },
  },
  {
    latex: "\\operatorname{n}_0",
    symbol: "n₀",
    name: "Loschmidt constant (273.15 K, 100 kPa)",
    aliases:
      "Loschmidt number gas number density n0 standard temperature pressure STP IUPAC 100kpa",
    binding: {
      name: "CalculatorLoschmidtConstant",
      value: "\\frac{\\operatorname{N}_{A}}{\\operatorname{V}_{m}}",
    },
  },
  // IAU conventional and nominal astronomical quantities.
  {
    latex: "\\operatorname{au}",
    symbol: "au",
    name: "Astronomical unit",
    upright: true,
    aliases: "astronomical distance AU sun earth distance",
    binding: { name: "CalculatorAstronomicalUnit", value: "149597870700" },
  },
  {
    latex: "\\operatorname{pc}",
    symbol: "pc",
    name: "Parsec",
    upright: true,
    aliases: "parallax second astronomical distance",
    binding: {
      name: "CalculatorParsec",
      value: "\\frac{648000\\operatorname{au}}{\\pi}",
    },
  },
  {
    latex: "\\operatorname*{R}_{\\odot}",
    symbol: "R_☉",
    name: "Nominal solar radius",
    aliases: "sun radius r_sun rsun",
    binding: { name: "CalculatorNominalSolarRadius", value: "695700000" },
  },
  {
    latex: "\\operatorname*{L}_{\\odot}",
    symbol: "L_☉",
    name: "Nominal solar luminosity",
    aliases: "sun luminosity solar power l_sun lsun",
    binding: {
      name: "CalculatorNominalSolarLuminosity",
      value: "3.828\\times 10^{26}",
    },
  },
  {
    latex: "\\operatorname*{S}_{\\odot}",
    symbol: "S_☉",
    name: "Nominal solar irradiance",
    aliases: "solar constant solar flux total solar irradiance TSI s_sun ssun",
    binding: { name: "CalculatorNominalSolarIrradiance", value: "1361" },
  },
  {
    latex: "\\operatorname*{T}_{\\odot}",
    symbol: "T_☉",
    name: "Nominal solar effective temperature",
    aliases: "sun temperature solar temperature photosphere t_sun tsun",
    binding: { name: "CalculatorNominalSolarTemperature", value: "5772" },
  },
  {
    latex: "\\operatorname*{R}_{\\mathrm{E,eq}}",
    symbol: "R_E,eq",
    name: "Nominal Earth equatorial radius",
    aliases: "earth radius at equator terrestrial equatorial radius re",
    binding: {
      name: "CalculatorNominalEarthEquatorialRadius",
      value: "6378100",
    },
  },
  {
    latex: "\\operatorname*{R}_{\\mathrm{E,p}}",
    symbol: "R_E,p",
    name: "Nominal Earth polar radius",
    aliases: "earth radius at the poles terrestrial polar radius",
    binding: { name: "CalculatorNominalEarthPolarRadius", value: "6356800" },
  },
  {
    latex: "\\operatorname*{GM}_{\\odot}",
    symbol: "GM_☉",
    name: "Nominal solar gravitational parameter",
    aliases:
      "solar mass parameter Sun gravitational parameter gravitational constant solar mass gm_sun gmsun",
    binding: {
      name: "CalculatorNominalSolarMassParameter",
      value: "1.3271244\\times 10^{20}",
    },
  },
  {
    latex: "\\operatorname*{GM}_{E}",
    symbol: "GM_E",
    name: "Nominal Earth gravitational parameter",
    aliases:
      "Earth mass parameter terrestrial gravitational parameter mu earth gm_earth gmearth",
    binding: {
      name: "CalculatorNominalEarthMassParameter",
      value: "3.986004\\times 10^{14}",
    },
  },
  {
    latex: "\\operatorname*{GM}_{J}",
    symbol: "GM_J",
    name: "Nominal Jupiter gravitational parameter",
    aliases:
      "Jupiter mass parameter jovian gravitational parameter mu jupiter gm_jupiter gmjupiter",
    binding: {
      name: "CalculatorNominalJupiterMassParameter",
      value: "1.2668653\\times 10^{17}",
    },
  },
  // Planck units.
  {
    latex: "\\ell_{P}",
    symbol: "ℓ_P",
    name: "Planck length",
    aliases: "planck unit of length l_p lp",
    binding: { name: "CalculatorPlanckLength", value: 1.616255e-35 },
  },
  {
    latex: "\\operatorname{t}_{P}",
    symbol: "t_P",
    name: "Planck time",
    aliases: "planck unit of time tp",
    binding: { name: "CalculatorPlanckTime", value: 5.391247e-44 },
  },
  {
    latex: "\\operatorname{m}_{P}",
    symbol: "m_P",
    name: "Planck mass",
    aliases: "planck unit of mass",
    binding: { name: "CalculatorPlanckMass", value: 2.176434e-8 },
  },
  {
    latex: "\\operatorname{T}_{P}",
    symbol: "T_P",
    name: "Planck temperature",
    aliases: "planck unit of temperature",
    binding: { name: "CalculatorPlanckTemperature", value: 1.416784e32 },
  },
];
