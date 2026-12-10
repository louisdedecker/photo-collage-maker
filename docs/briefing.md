

# Briefing — Photo Collage Maker

The goal of this project is to create photo collages.
"
For example, the user provides a folder of photos, or drags and drops them onto the web page. The app then creates a canvas, a photo collage: it places all the photos arbitrarily, in the order they were given, side by side. The canvas layout is chosen by the app.

# Features
- user creates new project
  - user sets project settings (see below)
- user opens existing project
- file structure
  - create distinct folder in the web app 
    - /projects/[projectNamle]
      - settings.json
      - /sources/ >> All images go here.
      - /exports/ exported_[date]
- project settings
  - project name 
  - export image dimensionin pixels or cm (drop rown he selects)
  - dpi
  - Possibility to save a project settings config:
    - name / size / dpi. 
    - examples:
      - puzzle landscape: 64 x 48 cm, 300dpi, 
      - puzzle portrait 48 cm x 64 cm, 300dpi, 
- extra options
  - items layout blur: 0 by default
    - bigger value: overlaps all images that arent' at the border of the collage and creates a radial blur so they mix together
- export option
  - assembles images as one 

- limits
  - max 100 images (in .env file)

# UX
## home screen

## project screen
- tools pane (left)
  - change project settings
  - source pane ()
    - user can drag and drop images on that zone
    - if image already exists (by name): ask if overwrite or ignore
- work area (right of source pane)
  - shows the final collage image, centered with white borders around it
- on start user drags a lot of images in source pane
  - app asks if user want to automatically create collage
  - if so: assemble collage
  - assemble college: that's the hard part: tha app must respect the image proportions and suggest a layout that makes this work

