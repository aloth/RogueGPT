export interface PublicationEntry {
  id: string;
  badge: string;
  badgeTone: "primary" | "secondary" | "accent" | "dataset";
  kind: "paper" | "dataset";
  title: string;
  authors: string;
  venue: string;
  doi: string;
  doiUrl: string;
  conceptDoi?: string;
  conceptDoiUrl?: string;
  arxivUrl?: string;
  summary: string;
  bibtex: string;
}

export const PUBLICATIONS_PAGE_URL = "https://alexloth.com/research/publications/";

export const PUBLICATIONS: PublicationEntry[] = [
  {
    id: "joss-2026",
    badge: "JOSS 2026 · Primary Software Paper",
    badgeTone: "primary",
    kind: "paper",
    title:
      "RogueGPT: A Controlled Stimulus Generation Framework for News Authenticity Research",
    authors: "Alexander Loth, Martin Kappes, Marc-Oliver Pahl",
    venue: "Journal of Open Source Software, 11(125), 11219 (2026)",
    doi: "10.21105/joss.11219",
    doiUrl: "https://doi.org/10.21105/joss.11219",
    summary:
      "Peer-reviewed software paper documenting the RogueGPT architecture, combinatorial prompt engine, provenance schema, CLI, and research safeguards.",
    bibtex: `@article{loth2026roguegptjoss,
  author    = {Loth, Alexander and Kappes, Martin and Pahl, Marc-Oliver},
  title     = {{RogueGPT}: A Controlled Stimulus Generation Framework for News Authenticity Research},
  journal   = {Journal of Open Source Software},
  year      = {2026},
  volume    = {11},
  number    = {125},
  pages     = {11219},
  publisher = {The Open Journal},
  doi       = {10.21105/joss.11219},
  url       = {https://doi.org/10.21105/joss.11219}
}`,
  },
  {
    id: "informatik-2026",
    badge: "GI INFORMATIK 2026 · LNI P-384",
    badgeTone: "accent",
    kind: "paper",
    title:
      "RogueGPT as Agentic Infrastructure: Seeding Cross-Lingual Misinformation Simulations and Red-Teaming Social Media Agents",
    authors: "Alexander Loth, Martin Kappes, Marc-Oliver Pahl",
    venue: "INFORMATIK 2026: Digitale Resilienz, LNI Vol. P-384, pp. 291-310",
    doi: "10.18420/inf2026_20",
    doiUrl: "https://doi.org/10.18420/inf2026_20",
    summary:
      "Introduces the Model Context Protocol (MCP) agentic interface for cross-lingual misinformation simulations and systematic red-teaming of social media agents.",
    bibtex: `@inproceedings{loth2026roguegptgi,
  author    = {Loth, Alexander and Kappes, Martin and Pahl, Marc-Oliver},
  title     = {{RogueGPT} as Agentic Infrastructure: Seeding Cross-Lingual Misinformation Simulations and Red-Teaming Social Media Agents},
  booktitle = {INFORMATIK 2026: Digitale Resilienz},
  editor    = {Dehne, Julian and Stollberg, Daniel and Tschorsch, Florian},
  series    = {Lecture Notes in Informatics (LNI)},
  volume    = {P-384},
  pages     = {291--310},
  year      = {2026},
  publisher = {Gesellschaft f{\\"u}r Informatik},
  address   = {Bonn, Germany},
  doi       = {10.18420/inf2026_20},
  issn      = {2944-7682}
}`,
  },
  {
    id: "www-2026",
    badge: "ACM WWW '26 Companion · Ecosystem Analysis",
    badgeTone: "secondary",
    kind: "paper",
    title:
      "Industrialized Deception: The Collateral Effects of LLM-Generated Misinformation on Digital Ecosystems",
    authors: "Alexander Loth, Martin Kappes, Marc-Oliver Pahl",
    venue: "Companion Proceedings of the ACM Web Conference 2026 (WWW '26), pp. 295-302",
    doi: "10.1145/3774905.3795471",
    doiUrl: "https://doi.org/10.1145/3774905.3795471",
    arxivUrl: "https://arxiv.org/abs/2601.21963",
    summary:
      "Analyzes the systemic and collateral impacts of industrialized LLM-generated misinformation across digital media ecosystems.",
    bibtex: `@inproceedings{loth2026collateraleffects,
  author    = {Loth, Alexander and Kappes, Martin and Pahl, Marc-Oliver},
  title     = {Industrialized Deception: The Collateral Effects of {LLM}-Generated Misinformation on Digital Ecosystems},
  booktitle = {Companion Proceedings of the ACM Web Conference 2026},
  year      = {2026},
  month     = jun,
  publisher = {ACM},
  address   = {New York, NY, USA},
  pages     = {295--302},
  doi       = {10.1145/3774905.3795471},
  eprint    = {2601.21963},
  archivePrefix = {arXiv},
  primaryClass  = {cs.CY}
}`,
  },
  {
    id: "zenodo-dataset-v1-2-1",
    badge: "Zenodo Dataset · v1.2.1",
    badgeTone: "dataset",
    kind: "dataset",
    title:
      "RogueGPT Stimulus Corpus: A Multilingual LLM-Generated News Dataset (v1.2.1)",
    authors: "Alexander Loth",
    venue: "Zenodo Archive (2026) · Concept DOI 10.5281/zenodo.18703137",
    doi: "10.5281/zenodo.23053786",
    doiUrl: "https://doi.org/10.5281/zenodo.23053786",
    conceptDoi: "10.5281/zenodo.18703137",
    conceptDoiUrl: "https://doi.org/10.5281/zenodo.18703137",
    summary:
      "Archived multilingual news stimulus corpus with full provenance metadata. Cite the version DOI for reproducible snapshots or the concept DOI for the latest release.",
    bibtex: `@dataset{loth2026roguegptdata,
  title     = {{RogueGPT} Stimulus Corpus: A Multilingual {LLM}-Generated News Dataset},
  author    = {Loth, Alexander},
  year      = {2026},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.23053786},
  version   = {1.2.1},
  note      = {Concept DOI 10.5281/zenodo.18703137 always resolves to the latest version}
}`,
  },
];
