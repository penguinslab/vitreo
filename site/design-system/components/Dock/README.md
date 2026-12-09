# Dock

A second Clear pill fixed at the bottom centre: the current section name and pager dots. Page content scrolls beneath it, which is where refraction shows.

- Provide: the section label (one or two words) and one dot per section; the current dot is a 22px bar.
- The dock's width follows the label with a 0.5s spring-like ease. It switches tuning with the section under it.
- 24px above the bottom edge plus the safe-area inset. On phones it can also carry the nav links.
- Hide it while the footer is on screen.
