module EditorTest exposing (suite)

import Expect
import LineEditor
import Race
import Test exposing (Test, describe, test)


suite : Test
suite =
    let
        blank : LineEditor.Editor
        blank =
            LineEditor.init { limit = 96, historyLimit = 16 }

        typeKeys : String -> LineEditor.Editor -> LineEditor.Editor
        typeKeys keys editor =
            LineEditor.feed keys editor |> Tuple.first
    in
    describe "Counter prompt"
        [ test "split escape sequences put the inserted step before both B steps" <|
            \_ ->
                blank
                    |> typeKeys "abb\u{001B}["
                    |> LineEditor.feed "D\u{001B}[Da\u{000D}"
                    |> Tuple.second
                    |> List.map (\line -> Race.apply line Race.empty |> Result.map .split)
                    |> Expect.equal [ Ok 2 ]
        , test "pasting inside a wrapped command keeps the suffix and cannot submit" <|
            \_ ->
                let
                    editor : LineEditor.Editor
                    editor =
                        blank
                            |> typeKeys "counter create job 3\u{001B}[D"
                            |> LineEditor.paste "7\n"
                in
                Expect.equal
                    ( { row = 1, column = 5 }, [ "counter create job 73" ] )
                    ( LineEditor.position { columns = 22, prefix = 7 } editor
                    , LineEditor.feed "\u{000D}" editor |> Tuple.second
                    )
        ]
