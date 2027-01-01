# Project Dev Log

This is the notebook of the project where I take note of everything I do while working on it.
The goal is to then turn this into a rigorous publication/case study of the making of this 
same website as the first project to display on it itself.

## 2026, July 9

- **Goal:** initialization of the project.
- **Progress:** creation of the folder in my documents folder on my pc. download of git and 
setup with github. creation of the repository. writing of the README.md and of the devlog.md.
setup and ideation of the documentation process of this project. search for inspiration and 
ideas for the website's starting wireframe and design. discussion of mobile vs desktop design.
- **Challenges:** learning git and how to setup a web dev project. finding the right way of
documenting everything.

## 2026, December 21

- **Goal:** linux switch for the project as I transition my full pc away from windows
- **Progress:** installed new OS on new drive. cloned and git-synced the repositories on
the new OS inside of Documenti/PROGETTI.
- **Challenges:** learning how to continue a git-version-controlled project in a different 
environment to the one the project was first created in.

## 2026, December 28

- **Goal:** building the website wireframe + learning HTML and CSS from my previous course 
notes and from online resources + 1st day of writing code.
- **Progress:** designed mobile-first website wireframe first on iPad with Freeform then
learning and using Figma. studied HTML and CSS from Obsidian notes and 1h long courses on 
HTML and CSS from youtube. bought website domain "wavema.wiki" from hostinger for 1.99 eur a year
for the first year and 29.99 eur a year from there on. designed the description for the website on-search
and the image preview showed when sharing the link (using Figma). setting the designed logo 
also as the favicon. modified logo and favicon to have a transparent background. started working
on the style.css file and set constants like the background color of the page and the font. 
created the other two pages projects.html and photos.html. build the header and nav bar at the top
of the index.html home page. created a separate avatar image from Figma for the homepage's nav icon.
wrote the code for the header and nav bar at the top of the page, with links and a image wrapped
inside of the central link. started giving out css class names to the various components of the UI
to style them later. adjusted the font website-wide for weight and size. set up the header and nav
bar in the other two side pages as well copying over and adjusting the code from index.html
(projects and photos). styled the top navbar to look like the wireframe: yellow pill background, 
terracotta button-pills background, grey avatar background, right padding, right flex centering, 
right manipulation of the active states (change of color) for each section of the site, right font
size (no other overlapping setting for that). finished the top nav bar completely. wrote the html in index.html 
for the contents of body/main with the various sections style accordingly to their text type and
correctly divided into new css classes for each element (using the pill for the clickable curriculum).
adjusted the corner radius for each card and the sage green color to match the wireframe exactly. 
modified the rendition of the text to standard for the greeting and the bio, and big enough for the name.
built the footer section inside of main and made it stick to the bottom of the page (excluded from flex:column).
fixed the links for my social media. built the social media link icons in Figma and exported them in svg, then
added them to the images folder of the project. added a blank curriculum.pdf in the root of the project
folder to be modified later. fixed footer. added animations in the css using keyframes and transitions for tab change.
writing the html in projects.html for the main body to display a list of my projects. tweaking the links and
file structure of the project to also accommodate the preview images for each project and a projects-template.html.
titling the first project and making its own html page: the documentation of how I built the website itself, 
for the writing of which I will use this dev log as a starting point. refined animation speed and radii for
the projects page. built the html for the photos page. had the idea of using JavaScript in the script.js 
to automatically parse the added images just by file name without having to name every single one of them in the
photos.html page. built the css for the lightroom-style grid where each photo maintains its proper aspect ratio.
added lightbox native css and JavaScript capability to enlarge a single image to view it fully. removed the
corner radii around the images then enlarged to display them fully. changed the page-main maximum width
setting in style.css to better fit desktop interfaces. rebuilt the html structure of project-template.html and styled it.
duplicated project-template.html and rebuilt Building my personal website.html in its image. finished writing this log.
- **Challenges:** learning css and JavaScript.

## 2027, January 1st

- **Goal:** complete overhaul and release of v2.0.0
- **Progress:** new UI/UX, more features and customization, more animations, more interactivity, full proper desktop design,
research of concepts and inspiration, brainstorming. Caching implementation, Caddyfile specific for Caddy self-hosting in 
Ubuntu in a proxmox CT, new assets (redesigned svgs) and new file format adoption for images (WebP)
- **Challenges**: "return" button functionality blinking (JavaScript)